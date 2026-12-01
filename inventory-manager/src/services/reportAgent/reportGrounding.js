const metrics = {
  fastest: { field: 'leadTimeDays', direction: 1 },
  cheapest: { field: 'wholesalePrice', direction: 1 },
  highest_stock: { field: 'stock', direction: -1 }
};

export function productLine(product, suppliers, metric) {
  const stock = product.stock === 0 ? 'is sold out (0 units)' : `has ${product.stock} copies left`;
  const lead = `**${product.name}** ${stock}`;
  if (metric === 'none') return lead + '.';
  const eligible = suppliers.filter(({ reachable, products }) =>
    reachable && products.some(({ sku, stock }) => sku === product.sku && stock > 0));
  if (!eligible.length) return `${lead}. No in-stock offers verified.`;
  const comparisons = (metric === 'all' ? Object.keys(metrics) : [metric]).map((key) => {
    const { field, direction } = metrics[key];
    const offers = eligible.map(({ supplier, products }) => ({ supplier, value: products.find(({ sku }) => sku === product.sku)[field] }));
    const best = offers.reduce((value, offer) => direction * offer.value < direction * value ? offer.value : value, offers[0].value);
    const names = offers.filter(({ value }) => value === best).map(({ supplier }) => supplier);
    const supplier = names.join(' and ');
    if (key === 'fastest') return `${supplier} ${names.length > 1 ? 'tie for fastest' : 'is fastest'}, with an estimated ${best}-day lead time`;
    if (key === 'cheapest') return `${supplier} ${names.length > 1 ? 'tie for the lowest wholesale price' : 'has the lowest wholesale price'} at $${best.toFixed(2)} per copy`;
    return `${supplier} ${names.length > 1 ? 'each have' : 'has'} the most available: ${best} copies`;
  });
  return `${lead}. ${comparisons.join('. ')}.`;
}

export function verifyReport(content, lines) {
  if (typeof content !== 'string') return false;
  const output = content.trim().split(/\r?\n/).filter((line) => line.trim()).map((line) => line.trim().replace(/^[-*] /, ''));
  const expected = [...lines].sort();
  return output.length === lines.length && output.sort().every((line, index) => line === expected[index]);
}
