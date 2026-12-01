import { createGuardrailsService } from '../guardrails.js';
import { planningPrompt, writingPrompt } from './prompt.js';
import { productLine, verifyReport } from './reportGrounding.js';

const scopes = ['low_stock', 'out_of_stock', 'low_and_out_of_stock', 'all', 'summary'];
const metrics = ['fastest', 'cheapest', 'highest_stock', 'all', 'none'];
const planSchema = {
  type: 'object',
  properties: {
    inventoryScope: { type: 'string', enum: scopes },
    supplierMetric: { type: 'string', enum: metrics },
    threshold: { type: ['integer', 'null'], minimum: 0 }
  },
  required: ['inventoryScope', 'supplierMetric', 'threshold'],
  additionalProperties: false
};

function parsePlan(content) {
  const plan = JSON.parse(content);
  if (!plan || !scopes.includes(plan.inventoryScope) || !metrics.includes(plan.supplierMetric)) return null;
  if (plan.threshold != null && (!Number.isSafeInteger(plan.threshold) || plan.threshold < 0)) return null;
  return plan;
}

const smallNumbers = 'zero one two three four five six seven eight nine ten'.split(' ');
const quantity = '(\\d+|' + smallNumbers.join('|') + ')';
const upperBound = new RegExp('\\b(?:at most ' + quantity + ' (?:units?|copies)|' + quantity + '(?: (?:units?|copies))? or (?:fewer|less))\\b', 'i');

function applyStockFilter(plan, input) {
  // Anchor the filter to the games being selected when a supplier is also mentioned.
  const supplier = /\b(?:suppliers?|vendors?)\b/i.exec(input);
  let inventory = input;
  if (supplier) {
    const afterSupplier = input.slice(supplier.index + supplier[0].length);
    const target = /\bfor ((?:our |the )?(?:[\w-]+ ){0,3}(?:games|titles|items|products)\b.*)/i.exec(afterSupplier);
    inventory = target?.[1] ?? input.slice(0, supplier.index);
  }
  const bound = upperBound.exec(inventory);
  const soldOut = /\b(?:sold[ -]out|out[ -]of[ -]stock)\b/i.test(inventory);
  const low = /\b(?:low(?:[ -](?:in )?stocks?)?|running low)\b/i.test(inventory);
  if (bound) {
    const value = (bound[1] ?? bound[2]).toLowerCase();
    const threshold = smallNumbers.includes(value) ? smallNumbers.indexOf(value) : Number(value);
    if (Number.isSafeInteger(threshold)) {
      const positive = /\b(?:still in stock|excluding (?:sold[ -]out|zero))\b/i.test(inventory);
      return { ...plan, threshold, inventoryScope: positive ? 'low_stock' : 'low_and_out_of_stock' };
    }
  }
  if (soldOut) return { ...plan, inventoryScope: low ? 'low_and_out_of_stock' : 'out_of_stock' };
  if (low && plan.inventoryScope !== 'summary') return { ...plan, inventoryScope: 'low_stock' };
  return plan;
}

function selectProducts(products, { inventoryScope, threshold }) {
  if (inventoryScope === 'all') return products;
  return products.filter((product) => {
    if (product.stock === 0) return inventoryScope !== 'low_stock';
    return inventoryScope !== 'out_of_stock' && product.stock <= (threshold ?? product.lowStockThreshold);
  });
}

export function createReportAgentService({ ollamaService, inventoryAgent, supplierAgent, env = process.env }) {
  const guardrails = createGuardrailsService();
  const agent = {
    id: 'report_agent',
    name: 'Report Agent',
    get model() { return env.REPORT_MODEL || 'granite4:3b'; },
    async handleQuery(query, history, { onStatus = () => {}, signal } = {}) {
      const input = guardrails.validateInput(query);
      const toolsUsed = [];
      const result = (reply) => ({ reply, toolsUsed });
      const status = ({ name, model }) => onStatus({ state: 'active', agent: name, model, label: `${name} - ${model}` });
      const chat = (messages, temperature, format) => ollamaService.chat({
        modelOverride: agent.model, messages, temperature, format, think: null, signal
      });
      await status(agent);
      let plan;
      try {
        const answer = await chat([
          { role: 'system', content: planningPrompt },
          ...guardrails.sanitizeHistory(history).filter(({ role }) => role === 'user'),
          { role: 'user', content: input }
        ], 0, planSchema);
        plan = parsePlan(answer.content);
      } catch {
        signal?.throwIfAborted();
      }
      if (!plan && /\binventory report\b/i.test(input) && upperBound.test(input)
        && !/\b(?:supplier\w*|vendors?|wholesale|deliver\w*|restock\w*)\b/i.test(input)) {
        plan = { inventoryScope: 'low_and_out_of_stock', supplierMetric: 'none' };
      }
      if (!plan) return result('Which inventory items should I include, and what would you like to compare?');
      plan = applyStockFilter(plan, input);
      // Explicit comparisons in the current request override earlier conversation topics.
      if (/\b(?:lowest|cheapest|least expensive)\b.*\b(?:price|cost|quote)\b|\bcheapest\b/i.test(input)) {
        plan.supplierMetric = 'cheapest';
      } else if (/\b(?:most|highest|largest)\b.*\b(?:copies|units|stock|quantity)\b/i.test(input)) {
        plan.supplierMetric = 'highest_stock';
      } else if (/\b(?:fastest|soonest|quickly|quickest)\b/i.test(input)) {
        plan.supplierMetric = 'fastest';
      }
      await status(inventoryAgent);
      toolsUsed.push('list_inventory');
      const products = await inventoryAgent.getReportProducts(signal);
      signal?.throwIfAborted();
      const { supplierMetric, inventoryScope } = plan;
      const selected = selectProducts(products, plan);
      if (inventoryScope === 'summary' && supplierMetric === 'none') {
        const soldOut = selected.filter(({ stock }) => stock === 0).length;
        return result(`${products.length} games in the catalog, with ${selected.length - soldOut} low in stock and ${soldOut} sold out.`);
      }
      if (!selected.length) return result('No games match that inventory scope.');
      let suppliers = [];
      if (supplierMetric !== 'none') {
        await status(supplierAgent);
        toolsUsed.push('list_supplier_inventories');
        ({ suppliers } = await supplierAgent.getReportOffers(signal));
        signal?.throwIfAborted();
      }
      const lines = selected.map((product) => productLine(product, suppliers, supplierMetric));
      const unavailable = suppliers.filter(({ reachable }) => !reachable).map(({ supplier }) => supplier);
      if (unavailable.length) lines.unshift(`Comparison limited to responding suppliers. Could not check ${unavailable.join(', ')}.`);
      const fallback = lines.map((line) => `- ${line}`).join('\n');
      await status(agent);
      if (lines.length <= 20) {
        try {
          const answer = await chat([
            { role: 'system', content: writingPrompt },
            { role: 'user', content: JSON.stringify({ request: input, lines }) }
          ], 0.25);
          signal?.throwIfAborted();
          if (verifyReport(answer.content, lines)) return result(answer.content.trim().split(/\r?\n/).filter((line) => line.trim())
            .map((line) => '- ' + line.trim().replace(/^[-*] /, '')).join('\n'));
        } catch {
          signal?.throwIfAborted();
        }
      }
      return result(fallback);
    }
  };
  return agent;
}
