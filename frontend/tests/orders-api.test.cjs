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
    '\nmodule.exports = { createOrder, getOrder, listOrders, addItemToOrder, updateItemQuantity, removeItemFromOrder, checkoutOrder, recordPayment, cancelOrder, transferOrderResource, getOrderReceipt };';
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

test('getOrder sends GET to /orders/:id', async () => {
  let requestedUrl = '';
  const mockClient = {
    get: async (url) => {
      requestedUrl = url;
      return { data: { id: 'ord-101', orderNumber: 'ORD-101', status: 'OPEN', totalAmount: 85000 } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.getOrder('ord-101');

  assert.equal(requestedUrl, '/orders/ord-101');
  assert.equal(result.id, 'ord-101');
  assert.equal(result.totalAmount, 85000);
});

test('listOrders sends GET to /orders with branchId and status params', async () => {
  let requestedUrl = '';
  let requestedConfig = null;
  const mockClient = {
    get: async (url, config) => {
      requestedUrl = url;
      requestedConfig = config;
      return { data: [{ id: 'ord-1' }, { id: 'ord-2' }] };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.listOrders('b-central', 'OPEN');

  assert.equal(requestedUrl, '/orders');
  assert.equal(requestedConfig?.params?.branchId, 'b-central');
  assert.equal(requestedConfig?.params?.status, 'OPEN');
  assert.equal(result.length, 2);
});

test('updateItemQuantity sends PUT to /orders/:id/items/:itemId', async () => {
  let requestedUrl = '';
  let requestedBody = null;
  const mockClient = {
    put: async (url, body) => {
      requestedUrl = url;
      requestedBody = body;
      return { data: { id: 'ord-1', subtotal: 90000, totalAmount: 99000 } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.updateItemQuantity('ord-1', 'item-456', 5);

  assert.equal(requestedUrl, '/orders/ord-1/items/item-456');
  assert.equal(requestedBody.quantity, 5);
  assert.equal(result.totalAmount, 99000);
});

test('removeItemFromOrder sends DELETE to /orders/:id/items/:itemId', async () => {
  let requestedUrl = '';
  const mockClient = {
    delete: async (url) => {
      requestedUrl = url;
      return { data: { id: 'ord-1', items: [] } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.removeItemFromOrder('ord-1', 'item-456');

  assert.equal(requestedUrl, '/orders/ord-1/items/item-456');
  assert.equal(result.id, 'ord-1');
});

test('checkoutOrder sends POST to /orders/:id/checkout', async () => {
  let requestedUrl = '';
  const mockClient = {
    post: async (url) => {
      requestedUrl = url;
      return { data: { id: 'ord-1', status: 'PENDING_PAYMENT' } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.checkoutOrder('ord-1');

  assert.equal(requestedUrl, '/orders/ord-1/checkout');
  assert.equal(result.status, 'PENDING_PAYMENT');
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

test('transferOrderResource sends POST to /orders/:id/transfer-resource', async () => {
  let requestedUrl = '';
  let requestedBody = null;
  const mockClient = {
    post: async (url, body) => {
      requestedUrl = url;
      requestedBody = body;
      return { data: { id: 'ord-1', resourceId: body.targetResourceId, status: 'OPEN' } };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const result = await api.transferOrderResource('ord-1', 'table-2');

  assert.equal(requestedUrl, '/orders/ord-1/transfer-resource');
  assert.equal(requestedBody.targetResourceId, 'table-2');
  assert.equal(result.resourceId, 'table-2');
});

test('getOrderReceipt sends GET to /orders/:id/receipt', async () => {
  let requestedUrl = '';
  const mockClient = {
    get: async (url) => {
      requestedUrl = url;
      return {
        data: {
          receiptNumber: 'HD-ORD-1',
          receiptType: 'OFFICIAL',
          orderId: 'ord-1',
          orderNumber: 'ORD-1',
          payableAmount: 70000,
        },
      };
    },
  };

  const api = await loadOrdersApi(mockClient);
  const receipt = await api.getOrderReceipt('ord-1');

  assert.equal(requestedUrl, '/orders/ord-1/receipt');
  assert.equal(receipt.receiptNumber, 'HD-ORD-1');
  assert.equal(receipt.receiptType, 'OFFICIAL');
});

test('listOrders forwards statuses, date range, query, and limit options', async () => {
  let requestedParams = null;
  const mockClient = {
    get: async (_url, config) => {
      requestedParams = config?.params;
      return { data: [] };
    },
  };
  const api = await loadOrdersApi(mockClient);
  await api.listOrders('branch-1', {
    statuses: ['COMPLETED', 'CANCELLED'],
    from: '2026-12-01',
    to: '2026-12-08',
    q: 'ORD-99',
    limit: 21,
  });
  assert.deepEqual({ ...requestedParams }, {
    branchId: 'branch-1',
    statuses: 'COMPLETED,CANCELLED',
    from: '2026-12-01',
    to: '2026-12-08',
    q: 'ORD-99',
    limit: '21',
  });
});

