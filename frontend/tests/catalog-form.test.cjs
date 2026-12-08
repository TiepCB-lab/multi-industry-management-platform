const { test, after } = require('node:test');
const assert = require('node:assert/strict');

let server;
let form;
async function helpers() {
  if (!form) {
    const { createServer } = await import('vite');
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
    form = await server.ssrLoadModule('/src/modules/catalog/catalogForm.ts');
  }
  return form;
}
after(async () => { if (server) await server.close(); });

test('suggests the next code for a known group without colliding with another group', async () => {
  const { suggestCatalogCode } = await helpers();
  const items = [
    { category: 'Đồ uống', code: 'DRINK-01' },
    { category: 'Đồ uống', code: 'DRINK-02' },
    { category: 'Khác', code: 'drink-03' },
  ];
  assert.equal(suggestCatalogCode('Đồ uống', items), 'DRINK-04');
  assert.equal(suggestCatalogCode('Nhóm mới', items), '');
  assert.equal(suggestCatalogCode('Đồ uống', [...items, { category: 'Đồ uống', code: 'TEA-01' }, { category: 'Đồ uống', code: 'TEA-02' }]), '');
  assert.equal(suggestCatalogCode('Khác', [{ category: 'Khác', code: 'A12-009' }]), 'A12-010');
  assert.equal(suggestCatalogCode('Khác', [{ category: 'Khác', code: '123' }]), '124');
  assert.equal(suggestCatalogCode('Khác', [{ category: 'Khác', code: 'A\n01' }]), '');
});

test('converts thousands and preserves existing fractional VND values', async () => {
  const { parseThousands, formatThousands } = await helpers();
  assert.equal(parseThousands('25'), 25000);
  assert.equal(parseThousands('25,5'), 25500);
  assert.equal(parseThousands('0.00001'), 0.01);
  assert.equal(parseThousands('9999999999.99999'), 9999999999999.99);
  for (const value of [0, 0.01, 125.5, 25000, 9999999999999.99]) assert.equal(parseThousands(formatThousands(value)), value);
  for (const value of ['', '-1', '1e3', '0.000001', '10000000000', '25.']) assert.equal(parseThousands(value), null);
});

test('resolves distinct deterministic icons and tones for Vietnamese product categories', async () => {
  await helpers();
  const visuals = await server.ssrLoadModule('/src/modules/catalog/categoryVisuals.tsx');
  const drink = visuals.resolveCategoryVisual('Đồ uống');
  const coffee = visuals.resolveCategoryVisual('Cà phê');
  const beer = visuals.resolveCategoryVisual('Bia & rượu');
  const food = visuals.resolveCategoryVisual('Món ăn');
  const grill = visuals.resolveCategoryVisual('Đồ nướng');
  const seafood = visuals.resolveCategoryVisual('Hải sản');
  const fruit = visuals.resolveCategoryVisual('Trái cây');
  const service = visuals.resolveCategoryVisual('Phụ thu', 'SERVICE');

  assert.equal(drink.tone, 'sky');
  assert.equal(coffee.tone, 'coffee');
  assert.equal(beer.tone, 'amber');
  assert.equal(food.tone, 'orange');
  assert.equal(grill.tone, 'red');
  assert.equal(seafood.tone, 'teal');
  assert.equal(fruit.tone, 'emerald');
  assert.equal(service.tone, 'violet');
  assert.notEqual(food.icon, grill.icon);
  assert.notEqual(drink.icon, beer.icon);
  assert.deepEqual(visuals.resolveCategoryVisual('Nhóm tự đặt A').tone, visuals.resolveCategoryVisual('Nhóm tự đặt A').tone);
});
