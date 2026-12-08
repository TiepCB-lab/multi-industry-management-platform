const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
let server;
after(async () => { if (server) await server.close(); delete global.localStorage; });

test('sessions and settlement show server state and respect visible role controls', async () => {
  const { createServer } = await import('vite');
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const [{ SessionsPage }, { OrderSettlement }, { OrderReceiptModal }, { AuthProvider }, { QueryClient, QueryClientProvider }, { MemoryRouter }] = await Promise.all([
    server.ssrLoadModule('/src/modules/sessions/SessionsPage.tsx'),
    server.ssrLoadModule('/src/modules/orders/OrderSettlement.tsx'),
    server.ssrLoadModule('/src/modules/orders/OrderReceiptModal.tsx'),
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
  const settlement = (target = order) => render(React.createElement(OrderSettlement, { order: target, tenantId: 'tenant-a', branchId: 'branch-a', username: 'test' }));
  assert.doesNotMatch(settlement(), />Thanh toán</);
  assert.match(settlement(), /Phiếu tạm tính/);
  client.setQueryData(['profile', 'tenant-a', 'test'], { roles: ['ROLE_CASHIER'] });
  assert.match(settlement(), />Thanh toán</);
  assert.doesNotMatch(settlement(), />Hủy đơn</);
  assert.match(settlement({ ...order, status: 'COMPLETED' }), /Xuất hóa đơn/);
  assert.doesNotMatch(settlement({ ...order, status: 'OPEN' }), /Xuất hóa đơn|Phiếu tạm tính/);
  client.setQueryData(['order-receipt', 'o1'], {
    receiptNumber: 'HD-ORD-1',
    receiptType: 'OFFICIAL',
    issuedAt: '2026-12-07T10:00:00Z',
    orderId: 'o1',
    orderNumber: 'ORD-1',
    orderStatus: 'COMPLETED',
    businessName: 'CLB Bi-a',
    branchName: 'Chi nhánh 1',
    resourceName: 'Bàn 02',
    items: [{ id: 'i1', itemName: 'Cà phê', unitPrice: 25000, quantity: 2, totalPrice: 50000 }],
    sessions: [{ sessionId: 's1', resourceId: 'r1', resourceName: 'Bàn 01', startTime: '2026-12-07T09:00:00Z', endTime: '2026-12-07T10:00:00Z', durationMinutes: 60, timeCharge: 60000 }],
    subtotal: 50000,
    timeCharge: 60000,
    taxAmount: 0,
    discountAmount: 0,
    totalAmount: 110000,
    payableAmount: 110000,
    roundingAdjustment: 0,
    payment: { paymentId: 'p1', paymentMethod: 'CASH', paymentStatus: 'SUCCESS', amountPaid: 110000, transactionReference: 'TXN-1', recordedAt: '2026-12-07T10:00:00Z', recordedBy: 'cashier' },
    createdAt: '2026-12-07T09:00:00Z',
    updatedAt: '2026-12-07T10:00:00Z',
  });
  const receiptModalHtml = render(React.createElement(OrderReceiptModal, { orderId: 'o1', orderNumber: 'ORD-1', onClose: () => {} }));
  assert.match(receiptModalHtml, /HD-ORD-1/);
  assert.match(receiptModalHtml, /HÓA ĐƠN THANH TOÁN/);
  assert.match(receiptModalHtml, /TXN-1/);
  assert.match(receiptModalHtml, /In \/ Lưu PDF/);
  assert.doesNotMatch(receiptModalHtml, /Tải hóa đơn/);
  assert.match(html, /Đang hoạt động/);
  assert.match(html, /Lịch sử/);
  assert.match(html, /order-list-panel/);
});

test('cash change helpers generate Vietnamese bill suggestions and detect change or shortage', async () => {
  const { createServer } = await import('vite');
  if (!server) server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const settlement = await server.ssrLoadModule('/src/modules/orders/OrderSettlement.tsx');

  const suggestions135k = settlement.buildCashSuggestions(135000);
  assert.equal(suggestions135k[0], 135000);
  assert.ok(suggestions135k.includes(150000));
  assert.ok(suggestions135k.includes(200000));
  assert.ok(suggestions135k.includes(500000));

  assert.equal(settlement.parseCashInput('200.000'), 200000);
  assert.equal(settlement.parseCashInput('500 000'), 500000);
  assert.equal(settlement.parseCashInput(''), null);
  assert.equal(settlement.parseCashInput('-1000'), null);

  assert.deepEqual(settlement.calculateCashChange(135000, 200000), { valid: true, change: 65000, shortage: 0 });
  assert.deepEqual(settlement.calculateCashChange(135000, 135000), { valid: true, change: 0, shortage: 0 });
  assert.deepEqual(settlement.calculateCashChange(135000, 100000), { valid: false, change: 0, shortage: 35000 });
});
