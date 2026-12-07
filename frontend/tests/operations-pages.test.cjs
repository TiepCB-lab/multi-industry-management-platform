const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
let server;
after(async () => { if (server) await server.close(); delete global.localStorage; });

test('sessions and settlement show server state and respect visible role controls', async () => {
  const { createServer } = await import('vite');
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const [{ SessionsPage }, { OrderSettlement }, { AuthProvider }, { QueryClient, QueryClientProvider }, { MemoryRouter }] = await Promise.all([
    server.ssrLoadModule('/src/modules/sessions/SessionsPage.tsx'),
    server.ssrLoadModule('/src/modules/orders/OrderSettlement.tsx'),
    server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
    import('@tanstack/react-query'), import('react-router-dom'),
  ]);
  const session = { accessToken: 'test', expiresAt: Date.now() + 60000, username: 'test', fullName: 'Test',
    tenantId: 'tenant-a', branchIds: ['branch-a'], activeBranchId: 'branch-a' };
  global.localStorage = { getItem: key => key === 'mimp.auth.session.v1' ? JSON.stringify(session) : null };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['profile', 'tenant-a', 'test'], { roles: ['ROLE_STAFF'] });
  client.setQueryData(['allowed-resource-type', 'tenant-a'], 'TABLE_BILLIARDS');
  client.setQueryData(['resources', 'tenant-a', 'branch-a'], [{ id: 'r1', name: 'Bàn thật', resourceType: 'TABLE_BILLIARDS', status: 'OCCUPIED' }]);
  client.setQueryData(['sessions', 'tenant-a', 'branch-a'], [{ id: 's1', resourceId: 'r1', orderId: 'o1', status: 'ACTIVE', startTime: '2026-12-04T01:00:00Z' }]);
  const render = child => renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null, React.createElement(MemoryRouter, { initialEntries: ['/sessions?session=s1'] }, child))));
  const html = render(React.createElement(SessionsPage));
  assert.match(html, /Bàn thật/);
  assert.match(html, /Chuyển bàn/);
  assert.match(html, /Kết thúc phiên/);
  assert.doesNotMatch(html, /Hủy phiên/);
  client.setQueryData(['allowed-resource-type', 'tenant-a'], 'ROOM_KARAOKE');
  client.setQueryData(['resources', 'tenant-a', 'branch-a'], [{ id: 'r1', name: 'Phòng thật', resourceType: 'ROOM_KARAOKE', status: 'OCCUPIED' }]);
  const karaokeHtml = render(React.createElement(SessionsPage));
  assert.match(karaokeHtml, /Phòng thật/);
  assert.match(karaokeHtml, /Chuyển phòng/);
  const order = { id: 'o1', orderNumber: 'ORD-1', totalAmount: 10000.17, payableAmount: 10001, roundingAdjustment: 0.83, status: 'PENDING_PAYMENT', sessionId: null };
  const settlement = () => render(React.createElement(OrderSettlement, { order, tenantId: 'tenant-a', branchId: 'branch-a', username: 'test' }));
  assert.doesNotMatch(settlement(), />Thanh toán</);
  client.setQueryData(['profile', 'tenant-a', 'test'], { roles: ['ROLE_CASHIER'] });
  assert.match(settlement(), />Thanh toán</);
  assert.doesNotMatch(settlement(), />Hủy đơn</);
});
