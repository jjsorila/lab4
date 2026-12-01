import { describe, expect, it, vi } from 'vitest';
import { createReportAgentService } from '../../src/services/reportAgent/reportAgentService.js';
import { createRouterAgentService } from '../../src/services/routerAgent/routerAgentService.js';
import { verifyReport } from '../../src/services/reportAgent/reportGrounding.js';

const inventory = { name: 'Inventory Agent', model: 'inventory' };
const supplier = { name: 'Supplier Agent', model: 'supplier' };
const offer = (supplier, stock, wholesalePrice) => ({
  supplier, reachable: true, products: [{ sku: 'GAME-GTA6', stock, wholesalePrice, leadTimeDays: 1 }]
});

function setup({ inventoryScope = 'low_stock', supplierMetric = 'fastest', threshold = null } = {}) {
  const chat = vi.fn()
    .mockResolvedValueOnce({ content: JSON.stringify({ inventoryScope, supplierMetric, threshold }) })
    .mockResolvedValue({ content: 'Guaranteed delivery in 99 days.' });
  const list = vi.fn().mockResolvedValue([{ sku: 'GAME-GTA6', name: 'GTA 6', stock: 3, lowStockThreshold: 5 }]);
  const listSupplierInventories = vi.fn().mockResolvedValue({
    suppliers: [offer('Apex', 0, 10), offer('Vanguard', 15, 50), offer('Nexus', 25, 46.5)]
  });
  const agent = createReportAgentService({
    ollamaService: { chat },
    inventoryAgent: { ...inventory, getReportProducts: list }, supplierAgent: { ...supplier, getReportOffers: signal => listSupplierInventories(undefined, signal) }, env: {}
  });
  return { agent, chat, list, listSupplierInventories };
}

describe('Report Agent', () => {
  it('runs the dependency through the Router, preserves ties and falls back on unsupported claims', async () => {
    const { agent, list, listSupplierInventories, chat } = setup();
    const router = createRouterAgentService({
      model: 'router', agentRegistry: { delegate_to_report_agent: agent },
      ollamaService: { chat: vi.fn() }
    });
    const stages = [];
    const result = await router.handleQuery('Which games are low in stock, and who can restock each one the fastest?', [], {
      onStatus: ({ agent }) => stages.push(agent)
    });
    expect(stages).toEqual(['Router Agent', 'Report Agent', 'Inventory Agent', 'Supplier Agent', 'Report Agent']);
    expect(list.mock.invocationCallOrder[0]).toBeLessThan(listSupplierInventories.mock.invocationCallOrder[0]);
    expect(result.reply).toContain('Vanguard and Nexus tie for fastest');
    expect(result.reply).not.toMatch(/Apex|99/);
    expect(chat.mock.calls.map(([call]) => call.temperature)).toEqual([0, 0.25]);
  });
  it('selects cheapest available offers and qualifies outages', async () => {
    const { agent, listSupplierInventories } = setup({ supplierMetric: 'cheapest' });
    listSupplierInventories.mockResolvedValue({ suppliers: [offer('Apex', 0, 10), offer('Nexus', 25, 46.5), { supplier: 'Vanguard', reachable: false }] });
    const { reply } = await agent.handleQuery('Give me a cheapest restock report', []);
    expect(reply).toContain('Nexus has the lowest wholesale price at $46.50');
    expect(reply).toContain('Could not check Vanguard');
    expect(reply).not.toContain('Apex');
  });
  it.each([{ threshold: 2 }, { supplierMetric: 'none' }, { inventoryScope: 'summary', supplierMetric: 'none' }])('skips supplier work for %j', async (plan) => {
    const { agent, listSupplierInventories } = setup(plan);
    await agent.handleQuery('Give me an inventory report', []);
    expect(listSupplierInventories).not.toHaveBeenCalled();
  });
  it('safely handles malformed and invalid plans', async () => {
    for (const content of ['{', 'null', '{"inventoryScope":"low_stock","supplierMetric":"fastest","threshold":-1}']) {
      const { agent, chat, list } = setup();
      chat.mockReset().mockResolvedValue({ content });
      expect((await agent.handleQuery('Give me a report', [])).reply).toContain('Which inventory');
      expect(list).not.toHaveBeenCalled();
    }
  });
  it('verifies associations and all required lines', () => {
    expect(verifyReport('- Game 1: 2 units\n- Game 2: 5 units', ['Game 2: 5 units', 'Game 1: 2 units'])).toBe(true);
    expect(verifyReport('Game 1: 5 units\nGame 2: 2 units', ['Game 1: 2 units', 'Game 2: 5 units'])).toBe(false);
    expect(verifyReport(undefined, ['Game 1: 2 units'])).toBe(false);
  });
});

describe('explicit store stock filters', () => {
  it.each([
    ['Which supplier is cheapest for games we sold out of?', [0]],
    ['Report out-of-stock games', [0]],
    ['Report low or sold out games', [0, 1, 5]],
    ['Report low-stock games', [1, 5]],
    ['Inventory report: which games have five units or fewer?', [0, 1, 5]],
    ['Report games with 5 or less', [0, 1, 5]],
    ['Report games still in stock with at most 5 units', [1, 5]],
    ['Report all games, even if suppliers are sold out', [0, 1, 5, 6]]
  ])('filters %s', async (query, expected) => {
    const { agent, list } = setup({ inventoryScope: 'all', supplierMetric: 'none' });
    list.mockResolvedValue([0, 1, 5, 6].map(stock => ({ name: 'Item' + stock, stock, lowStockThreshold: 5 })));
    const { reply } = await agent.handleQuery(query, []);
    expect([...reply.matchAll(/Item(\d+)/g)].map(match => Number(match[1]))).toEqual(expected);
  });
});

describe('dependent report routing', () => {
  it.each([
    'Which games are low in stock, and who can deliver each one fastest?',
    'Which games are sold out, and who has the lowest in-stock price for each?',
    'Which games have five copies or fewer, and which supplier has the most copies of each?'
  ])('routes the original request intact: %s', async query => {
    const handleQuery = vi.fn().mockResolvedValue({ reply: 'Verified report', toolsUsed: [] });
    const chat = vi.fn();
    const router = createRouterAgentService({
      model: 'router', ollamaService: { chat },
      agentRegistry: { delegate_to_report_agent: { id: 'report_agent', name: 'Report Agent', model: 'granite', handleQuery } }
    });
    const result = await router.handleQuery(query, []);
    expect(result.routesUsed).toEqual(['delegate_to_report_agent']);
    expect(handleQuery.mock.calls[0][0]).toBe(query);
    expect(chat).not.toHaveBeenCalled();
  });
});

describe('current request metric overrides history', () => {
  it.each([
    ['Which games are sold out, and who has the lowest in-stock price for each?', 'lowest wholesale price', /Fastest:/],
    ['Which games have five copies or fewer, and which supplier has the most copies of each?', 'the most available', /Fastest:/]
  ])('uses the latest comparison for %s', async (query, label, forbidden) => {
    const { agent, list } = setup({ inventoryScope: 'all', supplierMetric: 'fastest' });
    list.mockResolvedValue([{ sku: 'GAME-GTA6', name: 'GTA 6', stock: 0, lowStockThreshold: 5 }]);
    const result = await agent.handleQuery(query, [{ role: 'user', content: 'Which low-stock games can be delivered fastest?' }]);
    {
      expect(result.reply).toContain(label);
      expect(result.reply).not.toMatch(forbidden);
    }
  });
});

it('recovers an explicit inventory-only threshold when planning returns invalid fields', async () => {
  const { agent, chat, listSupplierInventories } = setup();
  chat.mockReset().mockResolvedValue({ content: '{"inventoryScope":"five_or_fewer","supplierMetric":"inventory"}' });
  const result = await agent.handleQuery('Give me an inventory report showing games with five units or fewer, including sold-out titles. How many units do we have of each?', []);
  expect(result.reply).toContain('GTA 6');
  expect(result.toolsUsed).toEqual(['list_inventory']);
  expect(listSupplierInventories).not.toHaveBeenCalled();
  expect(chat.mock.calls[0][0].format.required).toContain('supplierMetric');
});
