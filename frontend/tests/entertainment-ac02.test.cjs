const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// ── Loader ────────────────────────────────────────────────────────────────────

async function stripTypes(file) {
  const { transformWithOxc } = await import('vite');
  return (await transformWithOxc(fs.readFileSync(file, 'utf8'), file)).code;
}

async function loadSessionsApi(mockApiClient) {
  const code =
    (await stripTypes('src/modules/sessions/sessionsApi.ts'))
      .replace(/import .* from ["'].*["'];/g, '')
      .replace(/export /g, '') +
    '\nmodule.exports = { startSession, endSession, cancelSession, getSession, listSessions, calculateUiTimeCharge, parsePricingSnapshot };';
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module, exports: module.exports,
    apiClient: mockApiClient, Date, Math, JSON, Promise,
  });
  return module.exports;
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

function makeSessionDto(overrides = {}) {
  return {
    id: 'ses-ac02-001',
    tenantId: 'tenant-ent',
    branchId: 'branch-bida',
    resourceId: 'res-bida-01',
    orderId: 'ord-ac02-001',
    pricingPolicyId: 'pol-001',
    pricingSnapshot: JSON.stringify({
      ratePerUnit: 15000,
      unitMinutes: 15,
      minimumMinutes: 15,
      roundingMode: 'CEILING',
    }),
    startTime: '2026-11-13T14:00:00Z',
    endTime: null,
    durationMinutes: 0,
    timeCharge: 0,
    status: 'ACTIVE',
    createdAt: '2026-11-13T14:00:00Z',
    updatedAt: '2026-11-13T14:00:00Z',
    ...overrides,
  };
}

// ── AC-02: Entertainment end-to-end cycle ─────────────────────────────────────

test('AC-02: startSession trên bàn bida → ACTIVE session gắn orderId mở (DEC-01)', async () => {
  let calledUrl = '';
  let calledBody = null;
  const mockClient = {
    post: async (url, body) => {
      calledUrl = url;
      calledBody = body;
      return { data: makeSessionDto({ resourceId: body.resourceId, branchId: body.branchId }) };
    },
  };
  const api = await loadSessionsApi(mockClient);
  const result = await api.startSession({ resourceId: 'res-bida-01', branchId: 'branch-bida' });

  assert.equal(calledUrl, '/sessions/start');
  assert.equal(calledBody.resourceId, 'res-bida-01');
  assert.equal(result.status, 'ACTIVE');
  assert.equal(result.resourceId, 'res-bida-01');
  assert.equal(result.orderId, 'ord-ac02-001', 'Phiên phải liên kết 1-1 với 1 Order mở');
});

test('AC-02: calculateUiTimeCharge tính cước giờ UI cho 75 phút chơi (5 block × 15.000đ = 75.000đ)', async () => {
  const api = await loadSessionsApi({});
  const snapshot = {
    ratePerUnit: 15000,
    unitMinutes: 15,
    minimumMinutes: 15,
    roundingMode: 'CEILING',
  };
  const start = '2026-11-13T14:00:00Z';
  const end = '2026-11-13T15:15:00Z'; // 75 phút sau

  const { elapsedMinutes, estimatedCharge } = api.calculateUiTimeCharge(start, end, snapshot);
  assert.equal(elapsedMinutes, 75);
  // 75 min / 15 min = 5 blocks * 15.000 = 75.000
  assert.equal(estimatedCharge, 75000);
});

test('AC-02: thêm 2 chai nước suối vào đơn của phiên → subtotal tăng, timeCharge chưa tính', async () => {
  const mockClient = {
    post: async (_url, body) => ({
      data: {
        id: 'ord-ac02-001',
        sessionId: 'ses-ac02-001',
        status: 'OPEN',
        subtotal: 30000,
        timeCharge: 0,
        totalAmount: 30000,
        items: [{
          id: 'item-wat-1',
          catalogItemId: body.catalogItemId,
          quantity: body.quantity,
          unitPrice: 15000,
          totalPrice: 30000,
        }],
      },
    }),
  };
  const ordersApi = await loadOrdersApi(mockClient);
  const result = await ordersApi.addItemToOrder('ord-ac02-001', { catalogItemId: 'prod-water', quantity: 2 });

  assert.equal(result.subtotal, 30000);
  assert.equal(result.timeCharge, 0);
  assert.equal(result.totalAmount, 30000);
  assert.equal(result.items[0].quantity, 2);
});

test('AC-02: endSession chốt phiên → COMPLETED với timeCharge và duration 75 phút từ server', async () => {
  let calledUrl = '';
  const mockClient = {
    post: async (url) => {
      calledUrl = url;
      return {
        data: makeSessionDto({
          status: 'COMPLETED',
          durationMinutes: 75,
          timeCharge: 75000,
          endTime: '2026-11-13T15:15:00Z',
        }),
      };
    },
  };
  const api = await loadSessionsApi(mockClient);
  const result = await api.endSession('ses-ac02-001');

  assert.equal(calledUrl, '/sessions/ses-ac02-001/end');
  assert.equal(result.status, 'COMPLETED');
  assert.equal(result.durationMinutes, 75);
  assert.equal(result.timeCharge, 75000);
});

test('AC-02: thanh toán đơn hàng gộp (tiền nước 30k + tiền giờ 75k = 105k) → giải phóng bàn', async () => {
  let calledUrl = '';
  let calledBody = null;
  const mockClient = {
    post: async (url, body) => {
      calledUrl = url;
      calledBody = body;
      return {
        data: {
          paymentId: 'pay-001',
          transactionReference: 'TXN-SIM-12345',
          orderStatus: 'COMPLETED',
          resourceReleased: true,
        },
      };
    },
  };
  const ordersApi = await loadOrdersApi(mockClient);
  const result = await ordersApi.recordPayment('ord-ac02-001', {
    paymentMethod: 'CASH',
    amountPaid: 105000,
  });

  assert.equal(calledUrl, '/orders/ord-ac02-001/payments');
  assert.equal(calledBody.amountPaid, 105000);
  assert.equal(result.orderStatus, 'COMPLETED');
  assert.equal(result.resourceReleased, true, 'Bàn phải được giải phóng về AVAILABLE');
});

test('AC-02: cancelSession hủy phiên khi chưa gọi món → CANCELLED với timeCharge=0', async () => {
  let calledUrl = '';
  const mockClient = {
    post: async (url) => {
      calledUrl = url;
      return {
        data: makeSessionDto({
          status: 'CANCELLED',
          durationMinutes: 0,
          timeCharge: 0,
        }),
      };
    },
  };
  const api = await loadSessionsApi(mockClient);
  const result = await api.cancelSession('ses-ac02-001');

  assert.equal(calledUrl, '/sessions/ses-ac02-001/cancel');
  assert.equal(result.status, 'CANCELLED');
  assert.equal(result.timeCharge, 0);
});
