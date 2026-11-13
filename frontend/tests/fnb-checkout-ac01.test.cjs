const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// ── Loader ────────────────────────────────────────────────────────────────────

async function stripTypes(file) {
  const { transformWithOxc } = await import('vite');
  return (await transformWithOxc(fs.readFileSync(file, 'utf8'), file)).code;
}

async function loadOrdersApi(mockApiClient) {
  const code =
    (await stripTypes('src/modules/orders/ordersApi.ts'))
      .replace(/import .* from ["'].*["'];/g, '')
      .replace(/export /g, '') +
    '\nmodule.exports = { createOrder, getOrder, listOrders, addItemToOrder, updateItemQuantity, removeItemFromOrder, checkoutOrder, recordPayment, cancelOrder };';
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module, exports: module.exports,
    apiClient: mockApiClient, Date, Promise,
  });
  return module.exports;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeOrderDto(overrides = {}) {
  return {
    id: 'ord-001', orderNumber: 'ORD-001',
    tenantId: 't-1', branchId: 'b-1',
    resourceId: 'res-01', sessionId: null,
    status: 'OPEN',
    items: [], subtotal: 0, timeCharge: 0,
    taxAmount: 0, discountAmount: 0, totalAmount: 0,
    paymentMethod: null,
    createdAt: '2026-11-13T03:00:00Z', updatedAt: '2026-11-13T03:00:00Z',
    ...overrides,
  };
}

// ── AC-01: Happy path checkout flow ──────────────────────────────────────────

test('AC-01 checkout: createOrder with resourceId → OPEN với totalAmount=0', async () => {
  const mockClient = {
    post: async (_url, body) => ({
      data: makeOrderDto({ resourceId: body.resourceId, status: 'OPEN', totalAmount: 0 }),
    }),
  };
  const api = await loadOrdersApi(mockClient);
  const result = await api.createOrder({ branchId: 'b-1', resourceId: 'res-01', customerName: 'Khách VIP' });
  assert.equal(result.status, 'OPEN');
  assert.equal(result.totalAmount, 0);
  assert.equal(result.resourceId, 'res-01');
});

test('AC-01 checkout: addItem snapshot unitPrice trong items[]', async () => {
  let calledUrl = '';
  const mockClient = {
    post: async (url, body) => {
      calledUrl = url;
      return {
        data: makeOrderDto({
          totalAmount: 170000,
          subtotal: 170000,
          timeCharge: 0,
          items: [{ id: 'item-1', catalogItemId: body.catalogItemId, itemName: 'Phở bò đặc biệt', unitPrice: 85000, quantity: body.quantity, totalPrice: 170000 }],
        }),
      };
    },
  };
  const api = await loadOrdersApi(mockClient);
  const result = await api.addItemToOrder('ord-001', { catalogItemId: 'prod-pho', quantity: 2 });
  assert.equal(calledUrl, '/orders/ord-001/items');
  assert.equal(result.totalAmount, 170000);
  assert.equal(result.subtotal, 170000);
  assert.equal(result.timeCharge, 0, 'timeCharge phải 0 cho F&B không phiên');
  assert.equal(result.items[0].unitPrice, 85000, 'unitPrice snapshot đúng');
  assert.equal(result.items[0].itemName, 'Phở bò đặc biệt');
});

test('AC-01 checkout: checkoutOrder chuyển sang PENDING_PAYMENT', async () => {
  let calledUrl = '';
  const mockClient = {
    post: async (url) => {
      calledUrl = url;
      return { data: makeOrderDto({ status: 'PENDING_PAYMENT', totalAmount: 340000 }) };
    },
  };
  const api = await loadOrdersApi(mockClient);
  const result = await api.checkoutOrder('ord-001');
  assert.equal(calledUrl, '/orders/ord-001/checkout');
  assert.equal(result.status, 'PENDING_PAYMENT');
});

test('AC-01 checkout: recordPayment CASH → resourceReleased=true, orderStatus=COMPLETED', async () => {
  let calledUrl = '', calledKey = '', calledBody = null;
  const mockClient = {
    post: async (url, body, cfg) => {
      calledUrl = url;
      calledKey = cfg?.headers?.['Idempotency-Key'] || '';
      calledBody = body;
      return {
        data: {
          paymentId: 'pay-001',
          orderId: 'ord-001',
          transactionReference: 'TXN-SIM-abc123',
          recordedAt: '2026-11-13T03:30:00Z',
          orderStatus: 'COMPLETED',
          resourceReleased: true,
        },
      };
    },
  };
  const api = await loadOrdersApi(mockClient);
  const result = await api.recordPayment('ord-001', { paymentMethod: 'CASH', amountPaid: 340000 }, 'pay-ac01-ord-001');

  assert.equal(calledUrl, '/orders/ord-001/payments');
  assert.equal(calledKey, 'pay-ac01-ord-001', 'Idempotency-Key phải được gửi đúng');
  assert.equal(calledBody.paymentMethod, 'CASH');
  assert.equal(calledBody.amountPaid, 340000);
  assert.equal(result.orderStatus, 'COMPLETED');
  assert.equal(result.resourceReleased, true, 'Bàn phải được giải phóng');
  assert.ok(result.transactionReference.startsWith('TXN-SIM-'), 'transactionReference phải có prefix TXN-SIM-');
});

test('AC-01 checkout: idempotent retry trả lại cùng paymentId', async () => {
  const fixedResult = {
    paymentId: 'pay-001', orderId: 'ord-001',
    transactionReference: 'TXN-SIM-abc123', recordedAt: '2026-11-13T03:30:00Z',
    orderStatus: 'COMPLETED', resourceReleased: true,
  };
  const mockClient = { post: async () => ({ data: fixedResult }) };
  const api = await loadOrdersApi(mockClient);

  const r1 = await api.recordPayment('ord-001', { paymentMethod: 'CASH', amountPaid: 340000 }, 'same-key');
  const r2 = await api.recordPayment('ord-001', { paymentMethod: 'CASH', amountPaid: 340000 }, 'same-key');
  assert.equal(r1.paymentId, r2.paymentId, 'Retry cùng key phải nhận cùng paymentId');
});

// ── AC-02: Cancelled order ────────────────────────────────────────────────────

test('AC-02 cancelled: cancelOrder gửi POST /cancel với reason', async () => {
  let calledBody = null;
  const mockClient = {
    post: async (_url, body) => {
      calledBody = body;
      return { data: makeOrderDto({ status: 'CANCELLED' }) };
    },
  };
  const api = await loadOrdersApi(mockClient);
  const result = await api.cancelOrder('ord-001', 'Khách đổi ý');
  assert.equal(result.status, 'CANCELLED');
  assert.equal(calledBody.reason, 'Khách đổi ý');
});

// ── Grain check ───────────────────────────────────────────────────────────────

test('grain: subtotal và timeCharge tách biệt trong OrderDto', async () => {
  const mockClient = {
    get: async () => ({
      data: makeOrderDto({
        status: 'COMPLETED',
        subtotal: 340000,
        timeCharge: 0,
        taxAmount: 0,
        totalAmount: 340000,
        items: [
          { id: 'i1', catalogItemId: 'prod-pho', itemName: 'Phở bò', unitPrice: 85000, quantity: 4, totalPrice: 340000 },
        ],
      }),
    }),
  };
  const api = await loadOrdersApi(mockClient);
  const result = await api.getOrder('ord-001');
  assert.equal(result.subtotal, 340000, 'subtotal = tổng món (grain fact_product_sales_daily)');
  assert.equal(result.timeCharge, 0, 'timeCharge = 0 cho F&B không phiên (grain fact_resource_utilization)');
  assert.equal(result.totalAmount, 340000);
});

test('listOrders lọc theo branchId cho ETL extract', async () => {
  let calledParams;
  const mockClient = {
    get: async (_url, cfg) => {
      calledParams = cfg?.params;
      return { data: [makeOrderDto({ status: 'COMPLETED' }), makeOrderDto({ id: 'ord-002', status: 'CANCELLED' })] };
    },
  };
  const api = await loadOrdersApi(mockClient);
  const list = await api.listOrders('b-central', 'ALL');
  assert.equal(calledParams.branchId, 'b-central');
  assert.equal(list.length, 2, 'Trả cả COMPLETED lẫn CANCELLED để ETL tự phân loại');
});

