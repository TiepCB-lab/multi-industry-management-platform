const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let server;
after(async () => { if (server) await server.close(); delete global.localStorage; });

test('server errors never show locally stored orders or successful payments', async () => {
  const { createServer } = await import('vite');
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const [{ OrdersPage }, { AuthProvider }, { QueryClient, QueryClientProvider }, { MemoryRouter }] = await Promise.all([
    server.ssrLoadModule('/src/modules/orders/OrdersPage.tsx'),
    server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
    import('@tanstack/react-query'),
    import('react-router-dom'),
  ]);
  const session = { accessToken: 'test', expiresAt: Date.now() + 60000, username: 'owner', fullName: 'Owner',
    tenantId: 'tenant-a', branchIds: ['branch-a'], activeBranchId: 'branch-a' };
  global.localStorage = { getItem: key => key.includes('auth') ? JSON.stringify(session) : JSON.stringify({ orders: [{ orderNumber: 'FAKE-LOCAL' }] }) };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } });
  await client.fetchQuery({ queryKey: ['orders', 'tenant-a', 'branch-a'], queryFn: async () => { throw new Error('API offline'); } }).catch(() => {});
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(MemoryRouter, null, React.createElement(OrdersPage)))));
  assert.match(html, /Không tải được đơn hàng/);
  assert.match(html, /Thử lại/);
  assert.doesNotMatch(html, /FAKE-LOCAL|thanh toán thành công|đã lưu đơn/i);
  client.setQueryData(['orders', 'tenant-a', 'branch-a'], [{
    id: 'server-a', orderNumber: 'SERVER-A', resourceId: null, status: 'OPEN', items: [], totalAmount: 12500,
  }]);
  client.setQueryData(['orders', 'tenant-a', 'branch-b'], [{
    id: 'server-b', orderNumber: 'SERVER-B', resourceId: null, status: 'OPEN', items: [], totalAmount: 900,
  }]);
  client.setQueryData(['allowed-resource-type', 'tenant-a'], 'TABLE_FNB');
  const loaded = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(MemoryRouter, null, React.createElement(OrdersPage)))));
  assert.match(loaded, /SERVER-A/);
  assert.match(loaded, /12.500/);
  assert.match(loaded, /Tạo đơn/);
  assert.doesNotMatch(loaded, /SERVER-B|FAKE-LOCAL/);
  client.setQueryData(['orders', 'tenant-a', 'branch-a'], [{
    id: 'server-a', orderNumber: 'SERVER-A', resourceId: null, status: 'PENDING_PAYMENT', items: [],
    totalAmount: 52468.17, payableAmount: 52469, roundingAdjustment: 0.83, timeCharge: 5966.67,
  }]);
  client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_BUSINESS_OWNER'] });
  const pending = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(MemoryRouter, { initialEntries: ['/orders?order=server-a'] }, React.createElement(OrdersPage)))));
  assert.match(pending, /52.469/);
  assert.doesNotMatch(pending, /Phần làm tròn đến đồng/);
  assert.match(pending, /5.966,67/);
  assert.doesNotMatch(pending, /Thông tin phiên/);
  client.setQueryData(['orders', 'tenant-a', 'branch-a'], [{
    id: 'server-a', orderNumber: 'SERVER-A', resourceId: 'room', sessionId: 'session-a', status: 'PENDING_PAYMENT', items: [],
    totalAmount: 52468.17, payableAmount: 52469, roundingAdjustment: 0.83, timeCharge: 5966.67,
  }]);
  client.setQueryData(['order-session', 'tenant-a', 'branch-a', 'session-a', 'server-a'], {
    tenantId: 'tenant-a', branchId: 'branch-a', orderId: 'server-a', startTime: '2026-12-04T04:00:00Z',
    endTime: '2026-12-04T04:02:59Z', elapsedSeconds: 179, status: 'COMPLETED', timeCharge: 5966.67,
    pricingSnapshot: JSON.stringify({ name: 'Ngày thường', ratePerUnit: 120000, unitMinutes: 60 }),
  });
  const withSession = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(MemoryRouter, { initialEntries: ['/orders?order=server-a'] }, React.createElement(OrdersPage)))));
  assert.match(withSession, /00:02:59/);
  assert.match(withSession, /Ngày thường/);
  assert.match(withSession, /120.000/);
  assert.match(withSession, /5.966,67/);
  client.setQueryData(['order-session', 'tenant-a', 'branch-a', 'session-a', 'server-a'], old => ({ ...old, timeCharge: 7000 }));
  const staleOrder = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(MemoryRouter, { initialEntries: ['/orders?order=server-a'] }, React.createElement(OrdersPage)))));
  assert.match(staleOrder, /Thông tin đơn chưa đồng bộ với phiên/);
  assert.match(staleOrder, /7.000/);
  client.removeQueries({ queryKey: ['order-session', 'tenant-a', 'branch-a', 'session-a', 'server-a'] });
  await client.fetchQuery({ queryKey: ['order-session', 'tenant-a', 'branch-a', 'session-a', 'server-a'],
    queryFn: async () => { throw new Error('Không kết nối'); }, retry: false }).catch(() => {});
  const failedSession = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(MemoryRouter, { initialEntries: ['/orders?order=server-a'] }, React.createElement(OrdersPage)))));
  assert.match(failedSession, /Không tải được thông tin phiên/);
  assert.match(failedSession, /Thử lại/);
  assert.doesNotMatch(failedSession, /00:02:59|Ngày thường/);

  client.setQueryData(['orders', 'tenant-a', 'branch-a'], [{
    id: 'server-a', orderNumber: 'SERVER-A', resourceId: 'room', sessionId: 'session-b', status: 'PENDING_PAYMENT', items: [],
    totalAmount: 105000, payableAmount: 105000, roundingAdjustment: 0, timeCharge: 105000,
  }]);
  client.setQueryData(['order-session', 'tenant-a', 'branch-a', 'session-b', 'server-a'], {
    id: 'session-b', tenantId: 'tenant-a', branchId: 'branch-a', orderId: 'server-a', startTime: '2026-12-04T05:00:00Z',
    endTime: '2026-12-04T05:30:00Z', elapsedSeconds: 1800, status: 'COMPLETED', timeCharge: 60000,
    pricingSnapshot: JSON.stringify({ name: 'Bàn VIP', ratePerUnit: 120000, unitMinutes: 60 }),
  });
  client.setQueryData(['order-sessions', 'tenant-a', 'branch-a', 'server-a'], [
    { id: 'session-a', timeCharge: 45000, status: 'COMPLETED' },
    { id: 'session-b', timeCharge: 60000, status: 'COMPLETED' },
  ]);
  const transferredHtml = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(MemoryRouter, { initialEntries: ['/orders?order=server-a'] }, React.createElement(OrdersPage)))));
  assert.match(transferredHtml, /2 chặng chuyển bàn/);
  assert.match(transferredHtml, /Tiền giờ chặng trước/);
  assert.match(transferredHtml, /45.000/);
  assert.match(transferredHtml, /60.000/);
  assert.match(transferredHtml, /Tổng tiền giờ gộp bill/);
  assert.doesNotMatch(transferredHtml, /Thông tin đơn chưa đồng bộ với phiên/);
});
