const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function stripTypes(file) {
  const { transformWithOxc } = await import('vite');
  return (await transformWithOxc(fs.readFileSync(file, 'utf8'), file)).code;
}

async function loadOrdersApi(mockApiClient) {
  const code = (await stripTypes('src/modules/orders/ordersApi.ts'))
    .replace(/import .* from ["'].*["'];/g, '')
    .replace(/export /g, '') +
    '\nmodule.exports = { createOrder, getOrder, listOrders, addItemToOrder, updateItemQuantity, removeItemFromOrder, checkoutOrder, recordPayment, cancelOrder };';
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    apiClient: mockApiClient,
    Date,
    Promise,
  });
  return module.exports;
}

test('createOrder sends POST to /orders with correct body', async () => {
  let requestedUrl = '';
  let requestedBody = null;
  const mockClient = {
    post: async (url, body) => {
      requestedUrl = url;
      requestedBody = body;
      return { data: { id: 'ord-123', status: 'OPEN', ...body } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.createOrder({ branchId: 'b1', resourceId: 'r1', customerName: 'Khách VIP' });

  assert.equal(requestedUrl, '/orders');
  assert.equal(requestedBody.customerName, 'Khách VIP');
  assert.equal(result.id, 'ord-123');
  assert.equal(result.status, 'OPEN');
});

test('addItemToOrder sends POST to /orders/:id/items', async () => {
  let requestedUrl = '';
  let requestedBody = null;
  const mockClient = {
    post: async (url, body) => {
      requestedUrl = url;
      requestedBody = body;
      return { data: { orderId: 'ord-1', items: [{ catalogItemId: body.catalogItemId, quantity: body.quantity }] } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.addItemToOrder('ord-1', { catalogItemId: 'cat-item-99', quantity: 3 });

  assert.equal(requestedUrl, '/orders/ord-1/items');
  assert.equal(requestedBody.catalogItemId, 'cat-item-99');
  assert.equal(requestedBody.quantity, 3);
  assert.equal(result.orderId, 'ord-1');
});

test('recordPayment attaches Idempotency-Key header', async () => {
  let requestedUrl = '';
  let requestedHeaders = null;
  let requestedBody = null;
  const mockClient = {
    post: async (url, body, config) => {
      requestedUrl = url;
      requestedBody = body;
      requestedHeaders = config?.headers;
      return { data: { paymentId: 'pay-1', orderStatus: 'COMPLETED', resourceReleased: true } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.recordPayment(
    'ord-100',
    { paymentMethod: 'CASH', amountPaid: 150000 },
    'custom-idempotency-key-001'
  );

  assert.equal(requestedUrl, '/orders/ord-100/payments');
  assert.equal(requestedBody.paymentMethod, 'CASH');
  assert.equal(requestedHeaders['Idempotency-Key'], 'custom-idempotency-key-001');
  assert.equal(result.orderStatus, 'COMPLETED');
  assert.equal(result.resourceReleased, true);
});

test('cancelOrder sends POST to /orders/:id/cancel with reason', async () => {
  let requestedUrl = '';
  let requestedBody = null;
  const mockClient = {
    post: async (url, body) => {
      requestedUrl = url;
      requestedBody = body;
      return { data: { id: 'ord-1', status: 'CANCELLED' } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.cancelOrder('ord-1', 'Khách đổi ý');

  assert.equal(requestedUrl, '/orders/ord-1/cancel');
  assert.equal(requestedBody.reason, 'Khách đổi ý');
  assert.equal(result.status, 'CANCELLED');
});

