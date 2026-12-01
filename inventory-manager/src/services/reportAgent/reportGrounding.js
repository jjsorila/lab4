const metrics = {
  fastest: { field: 'leadTimeDays', direction: 1, describe: (value) => `${value} day${value === 1 ? '' : 's'} estimated` },
  cheapest: { field: 'wholesalePrice', direction: 1, describe: (value) => `$${value.toFixed(2)} wholesale per unit` },
  highest_stock: { field: 'stock', direction: -1, describe: (value) => `${value} supplier units available` }
};

export function productLine(product, suppliers, metric) {
  const lead = `${product.name} — ${product.stock} in stock`;
  if (metric === 'none') return lead;
  const eligible = suppliers.filter(({ reachable, products }) =>
    reachable && products.some(({ sku, stock }) => sku === product.sku && stock > 0));
  if (!eligible.length) return `${lead}. No in-stock offers verified.`;
  const comparisons = (metric === 'all' ? Object.keys(metrics) : [metric]).map((key) => {
    const { field, direction, describe } = metrics[key];
    const offers = eligible.map(({ supplier, products }) => ({ supplier, value: products.find(({ sku }) => sku === product.sku)[field] }));
    const best = offers.reduce((value, offer) => direction * offer.value < direction * value ? offer.value : value, offers[0].value);
    const names = offers.filter(({ value }) => value === best).map(({ supplier }) => supplier);
    return `${names.join(' and ')} (${describe(best)})`;
  });
  return `${lead}. ${comparisons.join(', ')}.`;
}

export function verifyReport(content, lines) {
  if (typeof content !== 'string') return false;
  const output = content.trim().split(/\r?\n/).filter((line) => line.trim()).map((line) => line.trim().replace(/^[-*] /, ''));
  const expected = [...lines].sort();
  return output.length === lines.length && output.sort().every((line, index) => line === expected[index]);
}
