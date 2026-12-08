const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

test('PricingPoliciesPanel renders delete and toggle status actions for owner and hides them for non-owner', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const [panel, api, query] = await Promise.all([
      server.ssrLoadModule('/src/modules/settings/PricingPoliciesPanel.tsx'),
      server.ssrLoadModule('/src/shared/api/managementApi.ts'),
      import('@tanstack/react-query'),
    ]);
    assert.equal(typeof api.deleteTimePricingPolicy, 'function');
    assert.equal(typeof api.setTimePricingPolicyStatus, 'function');

    const client = new query.QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['time-pricing-policies', 'tenant-a'], [
      { id: 'p-2', name: 'Giá cũ', unitDurationMinutes: 60, minimumDurationMinutes: 0, ratePerUnit: 80000, roundingMode: 'PRORATED', active: false },
      { id: 'p-1', name: 'Ngày thường', unitDurationMinutes: 60, minimumDurationMinutes: 0, ratePerUnit: 100000, roundingMode: 'PRORATED', active: true },
      { id: 'p-3', name: 'Cuối tuần', unitDurationMinutes: 60, minimumDurationMinutes: 0, ratePerUnit: 180000, roundingMode: 'PRORATED', active: true },
    ]);

    const ownerHtml = renderToStaticMarkup(
      React.createElement(query.QueryClientProvider, { client }, React.createElement(panel.PricingPoliciesPanel, { tenantId: 'tenant-a', owner: true }))
    );
    assert.match(ownerHtml, /Ngừng dùng/);
    assert.match(ownerHtml, /Kích hoạt/);
    assert.match(ownerHtml, /Xóa/);
    assert.ok(ownerHtml.indexOf('Cuối tuần') < ownerHtml.indexOf('Ngày thường'), 'Active policies should be ordered alphabetically');
    assert.ok(ownerHtml.indexOf('Ngày thường') < ownerHtml.indexOf('Giá cũ'), 'Inactive policies should be listed after active policies');

    const staffHtml = renderToStaticMarkup(
      React.createElement(query.QueryClientProvider, { client }, React.createElement(panel.PricingPoliciesPanel, { tenantId: 'tenant-a', owner: false }))
    );
    assert.doesNotMatch(staffHtml, /Ngừng dùng|Kích hoạt|Xóa/);
  } finally {
    await server.close();
  }
});
