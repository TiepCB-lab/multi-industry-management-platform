const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

test('live reports scope results to the selected branch and expose reconciliation differences', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const [auth, page, ui, query] = await Promise.all([
      server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
      server.ssrLoadModule('/src/modules/reports/LiveReportsPage.tsx'),
      server.ssrLoadModule('/src/modules/reports/analyticsUi.tsx'),
      import('@tanstack/react-query'),
    ]);
    const session = { accessToken: 'test', expiresAt: Date.now() + 60000, username: 'owner', fullName: 'Owner', tenantId: 'tenant-a', branchIds: ['branch-a', 'branch-b'], activeBranchId: 'branch-a' };
    global.localStorage = { getItem: () => JSON.stringify(session) };
    const client = new query.QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_BUSINESS_OWNER'] });
    client.setQueryData(['allowed-resource-type', 'tenant-a'], 'TABLE_BILLIARDS');
    client.setQueryData(['analytics-batch', 'tenant-a'], null);
    const range = ui.dateRange('30');
    const row = (totalRevenue, productRevenue, timeServiceRevenue) => ({ date: range.end, totalRevenue, productRevenue, timeServiceRevenue, completedOrdersCount: 2, cancelledOrdersCount: 1, averageOrderValue: totalRevenue / 2 });
    client.setQueryData(['report-revenue', 'tenant-a', 'branch-a', range.start, range.end], [row(1000, 500, 499)]);
    client.setQueryData(['report-revenue', 'tenant-a', 'branch-b', range.start, range.end], [row(8000, 4000, 4000)]);
    const render = () => renderToStaticMarkup(React.createElement(query.QueryClientProvider, { client }, React.createElement(auth.AuthProvider, null, React.createElement(page.LiveReportsPage))));
    const a = render();
    assert.match(a, /1\.000 đ/);
    assert.match(a, /cần đối soát/);
    assert.match(a, new RegExp(`value="${ui.formatDate(range.start)}"`));
    assert.match(a, new RegExp(`value="${ui.formatDate(range.end)}"`));
    assert.equal(page.parseDisplayDate('01/12/2026'), '2026-12-01');
    assert.equal(page.parseDisplayDate('31/02/2026'), null);
    assert.doesNotMatch(a, /8\.000 đ/);
    session.activeBranchId = 'branch-b';
    const b = render();
    assert.match(b, /8\.000 đ/);
    assert.doesNotMatch(b, /1\.000 đ|cần đối soát/);
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_STAFF'] });
    assert.doesNotMatch(render(), /8\.000 đ/);
  } finally {
    delete global.localStorage;
    await server.close();
  }
});

test('batch request failure is not treated as an empty batch', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { apiClient } = await server.ssrLoadModule('/src/shared/api/apiClient.ts');
    const { reportsApi } = await server.ssrLoadModule('/src/modules/reports/reportsApi.ts');
    const original = apiClient.get;
    apiClient.get = async () => { throw new Error('offline'); };
    try { await assert.rejects(reportsApi.getLatestBatchInfo(), /offline/); }
    finally { apiClient.get = original; }
  } finally { await server.close(); }
});

test('dashboard and reports expose Cash, Transfer, Card reconciliation breakdown and chart', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const [auth, dashboard, reports, ui, query, router] = await Promise.all([
      server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
      server.ssrLoadModule('/src/modules/dashboard/DashboardPage.tsx'),
      server.ssrLoadModule('/src/modules/reports/LiveReportsPage.tsx'),
      server.ssrLoadModule('/src/modules/reports/analyticsUi.tsx'),
      import('@tanstack/react-query'),
      import('react-router-dom'),
    ]);
    const session = { accessToken: 'test', expiresAt: Date.now() + 60000, username: 'owner', fullName: 'Owner', tenantId: 'tenant-a', branchIds: ['branch-a'], activeBranchId: 'branch-a' };
    global.localStorage = { getItem: () => JSON.stringify(session) };
    const client = new query.QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_BUSINESS_OWNER'] });
    client.setQueryData(['allowed-resource-type', 'tenant-a'], 'TABLE_FNB');
    client.setQueryData(['analytics-batch', 'tenant-a'], null);
    client.setQueryData(['resources', 'tenant-a', 'branch-a'], []);
    client.setQueryData(['dashboard', 'tenant-a', 'branch-a'], {
      revenue: 600000,
      completed: 4,
      occupied: 1,
      resources: 5,
      pending: 0,
      fetchedAt: '2026-12-08T10:00:00Z',
      cashRevenue: 200000,
      cashCount: 2,
      transferRevenue: 300000,
      transferCount: 1,
      cardRevenue: 100000,
      cardCount: 1,
    });
    const range = ui.dateRange('30');
    client.setQueryData(['report-revenue', 'tenant-a', 'branch-a', range.start, range.end], []);
    client.setQueryData(['report-payment-methods', 'tenant-a', 'branch-a', range.start, range.end], [
      { date: '2026-12-07', cashRevenue: 100000, cashCount: 1, transferRevenue: 50000, transferCount: 1, cardRevenue: 0, cardCount: 0, totalRevenue: 150000, totalCount: 2 },
      { date: '2026-12-08', cashRevenue: 200000, cashCount: 2, transferRevenue: 300000, transferCount: 1, cardRevenue: 100000, cardCount: 1, totalRevenue: 600000, totalCount: 4 },
    ]);

    const dashboardHtml = renderToStaticMarkup(
      React.createElement(
        router.MemoryRouter,
        null,
        React.createElement(query.QueryClientProvider, { client }, React.createElement(auth.AuthProvider, null, React.createElement(dashboard.DashboardPage)))
      )
    );
    assert.match(dashboardHtml, /Chốt sổ hôm nay/);
    assert.match(dashboardHtml, /Tiền mặt/);
    assert.match(dashboardHtml, /200\.000/);
    assert.match(dashboardHtml, /Chuyển khoản/);
    assert.match(dashboardHtml, /300\.000/);
    assert.match(dashboardHtml, /Thẻ/);
    assert.match(dashboardHtml, /100\.000/);
    assert.match(dashboardHtml, /Biểu đồ cơ cấu/);

    const reportsHtml = renderToStaticMarkup(
      React.createElement(query.QueryClientProvider, { client }, React.createElement(auth.AuthProvider, null, React.createElement(reports.LiveReportsPage)))
    );
    assert.match(reportsHtml, /Chốt sổ thanh toán/);

    const totals = ui.sumPaymentMethods([
      { date: '2026-12-07', cashRevenue: 100000, cashCount: 1, transferRevenue: 50000, transferCount: 1, cardRevenue: 0, cardCount: 0, totalRevenue: 150000, totalCount: 2 },
      { date: '2026-12-08', cashRevenue: 200000, cashCount: 2, transferRevenue: 300000, transferCount: 1, cardRevenue: 100000, cardCount: 1, totalRevenue: 600000, totalCount: 4 },
    ]);
    assert.equal(totals.cashRevenue, 300000);
    assert.equal(totals.cashCount, 3);
    assert.equal(totals.transferRevenue, 350000);
    assert.equal(totals.cardRevenue, 100000);
    assert.equal(totals.totalRevenue, 750000);
    assert.equal(totals.totalCount, 6);
  } finally {
    delete global.localStorage;
    await server.close();
  }
});
