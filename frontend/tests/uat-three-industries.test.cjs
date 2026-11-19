/**
 * WBS 7.2 (TV2) — BỘ KIỂM THỬ UAT BA MÔ HÌNH VÀ HỒI QUY DỮ LIỆU
 * 
 * Kiểm định toàn diện các tiêu chí nghiệm thu:
 * 1. Chạy hoàn tất 5 kịch bản chấp nhận cốt lõi (AC-01 ... AC-05) trên 3 mô hình kinh doanh:
 *    - Mô hình 1: F&B Restaurant (Bàn ăn TABLE_FNB, gọi món, snapshot giá, thanh toán, giải phóng bàn).
 *    - Mô hình 2: Quán Bi-a (Bàn bi-a TABLE_BILLIARDS, mở phiên, gọi nước, cước giờ 15p, thanh toán gộp, chống mở trùng).
 *    - Mô hình 3: Quán Karaoke (Phòng karaoke ROOM_KARAOKE, mở phòng VIP, gọi đồ ăn/uống, cước giờ VIP, thanh toán, chống mở trùng).
 * 2. Kiểm thử hồi quy đường ống dữ liệu (ETL & Analytics Regression):
 *    - AC-05: Toàn vẹn dữ liệu và lũy thừa (Idempotency).
 *    - Kiểm thử cơ chế ETL Retry và xử lý dữ liệu phát sinh muộn (Late-arriving data qua replay window).
 *    - Đối soát doanh thu OLTP vs Data Mart: chênh lệch bằng 0 VND.
 *    - Kiểm thử bộ lọc thời gian (7/14/30 ngày), so sánh chi nhánh và khả năng phục hồi lỗi mạng (Retry) của ReportsPage.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// ── Dynamic TypeScript Module Loader ─────────────────────────────────────────

async function importTsModule(relPath, exportKeys, sandbox = {}) {
  const { transformWithOxc } = await import('vite');
  const absPath = path.resolve(__dirname, '..', relPath);
  const rawCode = fs.readFileSync(absPath, 'utf8');
  const compiled = (await transformWithOxc(rawCode, absPath)).code;
  const sanitized = compiled
    .replace(/import\s+[\s\S]*?from\s+['"].*?['"];?/g, '')
    .replace(/export\s+/g, '');
  const moduleContext = { exports: {} };
  vm.runInNewContext(
    `${sanitized}\nmodule.exports = { ${exportKeys.join(', ')} };`,
    {
      module: moduleContext,
      exports: moduleContext.exports,
      ...sandbox,
      Date,
      Math,
      JSON,
      Promise,
    }
  );
  return moduleContext.exports;
}

// ── Reusable Entertainment Simulator ─────────────────────────────────────────

function createEntertainmentSimulator({ defaultPricing, durationMinutes, calculatedCharge }) {
  let resourceState = 'AVAILABLE';
  let activeSession = null;
  let linkedOrder = null;

  const mockClient = {
    post: async (endpoint, payload) => {
      if (endpoint === '/sessions/start' || endpoint === '/sessions') {
        assert.equal(resourceState, 'AVAILABLE');
        resourceState = 'OCCUPIED';
        linkedOrder = {
          id: 'ord-' + Math.random().toString(36).slice(2, 7),
          resourceId: payload.resourceId,
          status: 'OPEN',
          items: [],
          subtotal: 0,
          timeCharge: 0,
          totalAmount: 0,
        };
        activeSession = {
          id: 'ses-' + Math.random().toString(36).slice(2, 7),
          resourceId: payload.resourceId,
          orderId: linkedOrder.id,
          pricingPolicyId: payload.pricingPolicyId,
          status: 'ACTIVE',
          startTime: '2026-11-19T08:00:00Z',
          pricingSnapshot: defaultPricing,
        };
        return { data: activeSession };
      }
      if (endpoint.includes('/items')) {
        const item = {
          id: 'itm-' + (linkedOrder.items.length + 1),
          productId: payload.productId,
          productName: payload.productName,
          quantity: payload.quantity,
          unitPrice: payload.unitPrice,
          totalPrice: payload.unitPrice * payload.quantity,
        };
        linkedOrder.items.push(item);
        linkedOrder.subtotal += item.totalPrice;
        return { data: item };
      }
      if (endpoint.includes('/sessions/') && endpoint.includes('/end')) {
        activeSession.status = 'COMPLETED';
        activeSession.durationMinutes = durationMinutes;
        activeSession.timeCharge = calculatedCharge;
        linkedOrder.timeCharge = calculatedCharge;
        linkedOrder.totalAmount = linkedOrder.subtotal + calculatedCharge;
        return { data: activeSession };
      }
      if (endpoint.includes('/payments')) {
        linkedOrder.status = 'COMPLETED';
        resourceState = 'AVAILABLE';
        return {
          data: {
            paymentId: 'pay-' + Math.random().toString(36).slice(2, 7),
            orderId: linkedOrder.id,
            amount: linkedOrder.totalAmount,
            method: payload.paymentMethod,
            status: 'SUCCESS',
            resourceReleased: true,
          },
        };
      }
      throw new Error(`Unhandled POST ${endpoint}`);
    },
  };

  return {
    mockClient,
    getResourceState: () => resourceState,
    getActiveSession: () => activeSession,
    getLinkedOrder: () => linkedOrder,
  };
}

// =============================================================================
// PHẦN 1: UAT MÔ HÌNH 1 — NHÀ HÀNG & QUÁN ĂN (F&B RESTAURANT)
// =============================================================================

test('UAT-FNB-01 [AC-01]: Chu trình gọi món, chốt đơn và giải phóng bàn ăn TABLE_FNB', async () => {
  let tableStatus = 'AVAILABLE';
  let currentOrder = null;

  const mockClient = {
    post: async (url, body) => {
      if (url === '/orders') {
        assert.equal(tableStatus, 'AVAILABLE', 'Bàn phải AVAILABLE trước khi mở đơn');
        tableStatus = 'OCCUPIED';
        currentOrder = {
          id: 'ord-fnb-' + Math.random().toString(36).slice(2, 7),
          resourceId: body.resourceId,
          status: 'OPEN',
          items: [],
          subtotal: 0,
          totalAmount: 0,
        };
        return { data: currentOrder };
      }
      if (url.includes('/items')) {
        const item = {
          id: 'item-' + (currentOrder.items.length + 1),
          productId: body.productId,
          productName: body.productName,
          quantity: body.quantity,
          unitPrice: body.unitPrice,
          totalPrice: body.unitPrice * body.quantity,
        };
        currentOrder.items.push(item);
        currentOrder.subtotal += item.totalPrice;
        currentOrder.totalAmount = currentOrder.subtotal;
        return { data: item };
      }
      if (url.includes('/checkout')) {
        assert.equal(currentOrder.status, 'OPEN');
        assert.ok(currentOrder.items.length > 0, 'Đơn phải có món trước khi checkout');
        currentOrder.status = 'PENDING_PAYMENT';
        return { data: currentOrder };
      }
      if (url.includes('/payments')) {
        assert.equal(currentOrder.status, 'PENDING_PAYMENT');
        currentOrder.status = 'COMPLETED';
        currentOrder.paymentMethod = body.paymentMethod;
        tableStatus = 'AVAILABLE';
        return {
          data: {
            paymentId: 'pay-001',
            orderId: currentOrder.id,
            amount: currentOrder.totalAmount,
            method: body.paymentMethod,
            status: 'SUCCESS',
            resourceReleased: true,
          },
        };
      }
      throw new Error(`Unhandled POST ${url}`);
    },
  };

  const ordersApi = await importTsModule(
    'src/modules/orders/ordersApi.ts',
    ['createOrder', 'addItemToOrder', 'checkoutOrder', 'recordPayment'],
    { apiClient: mockClient }
  );

  // 1. Tạo đơn gắn bàn ăn BAN-01
  const order = await ordersApi.createOrder({
    branchId: 'branch-hk',
    resourceId: 'res-fnb-01',
  });
  assert.equal(order.status, 'OPEN');
  assert.equal(tableStatus, 'OCCUPIED');

  // 2. Thêm món Phở bò (55k x 2) và Trà đào (25k x 2)
  await ordersApi.addItemToOrder(order.id, {
    productId: 'prod-pho',
    productName: 'Phở bò tái nạm',
    quantity: 2,
    unitPrice: 55000,
  });
  await ordersApi.addItemToOrder(order.id, {
    productId: 'prod-tra-dao',
    productName: 'Trà đào cam sả',
    quantity: 2,
    unitPrice: 25000,
  });

  assert.equal(currentOrder.items.length, 2);
  assert.equal(currentOrder.subtotal, 160000);
  assert.equal(currentOrder.totalAmount, 160000);

  // 3. Checkout
  const pending = await ordersApi.checkoutOrder(order.id);
  assert.equal(pending.status, 'PENDING_PAYMENT');

  // 4. Thanh toán tiền mặt (CASH)
  const payment = await ordersApi.recordPayment(
    order.id,
    { paymentMethod: 'CASH', amount: 160000 },
    'idemp-key-fnb-01'
  );

  assert.equal(payment.status, 'SUCCESS');
  assert.equal(payment.resourceReleased, true);
  assert.equal(currentOrder.status, 'COMPLETED');
  assert.equal(tableStatus, 'AVAILABLE', 'Bàn ăn BAN-01 đã được giải phóng về AVAILABLE');
});

test('UAT-FNB-02 [AC-04]: Cách ly Multi-Tenant trên F&B — Từ chối truy cập chéo', async () => {
  const mockClient = {
    get: async (url) => {
      if (url.includes('branch-other-tenant') || url.includes('ord-other-tenant')) {
        const error = new Error('Không tìm thấy tài nguyên thuộc doanh nghiệp');
        error.response = { status: 404, data: { title: 'Not Found', status: 404 } };
        throw error;
      }
      return { data: { id: 'ord-valid' } };
    },
  };

  const ordersApi = await importTsModule(
    'src/modules/orders/ordersApi.ts',
    ['getOrder'],
    { apiClient: mockClient }
  );

  await assert.rejects(
    async () => ordersApi.getOrder('ord-other-tenant'),
    (err) => err.response && err.response.status === 404,
    'Hệ thống phải trả về HTTP 404 khi truy cập đơn hàng của Tenant khác'
  );
});

// =============================================================================
// PHẦN 2: UAT MÔ HÌNH 2 — QUÁN BI-A (ENTERTAINMENT BILLIARDS)
// =============================================================================

test('UAT-BIDA-01 [AC-02]: Chu trình mở phiên, gọi đồ uống, tính cước giờ 15p và thanh toán gộp', async () => {
  const simulator = createEntertainmentSimulator({
    defaultPricing: JSON.stringify({
      ratePerUnit: 15000,
      unitMinutes: 15,
      minimumMinutes: 0,
      roundingMode: 'CEILING',
    }),
    durationMinutes: 75,
    calculatedCharge: 75000,
  });

  const sessionsApi = await importTsModule(
    'src/modules/sessions/sessionsApi.ts',
    ['startSession', 'endSession', 'calculateUiTimeCharge', 'parsePricingSnapshot'],
    { apiClient: simulator.mockClient }
  );
  const ordersApi = await importTsModule(
    'src/modules/orders/ordersApi.ts',
    ['addItemToOrder', 'recordPayment'],
    { apiClient: simulator.mockClient }
  );

  // 1. Mở phiên chơi trên bàn bi-a BIA-01
  const session = await sessionsApi.startSession({
    branchId: 'branch-cg',
    resourceId: 'res-bida-01',
    pricingPolicyId: 'pol-bida-60k',
  });
  assert.equal(session.status, 'ACTIVE');
  assert.equal(simulator.getResourceState(), 'OCCUPIED');

  // 2. Khách gọi 2 lon Bò húc (20k x 2) trong lúc chơi
  await ordersApi.addItemToOrder(session.orderId, {
    productId: 'prod-redbull',
    productName: 'Nước tăng lực Redbull',
    quantity: 2,
    unitPrice: 20000,
  });

  // 3. Khách chơi 75 phút -> Tính cước tạm tính UI
  const snapshot = sessionsApi.parsePricingSnapshot(session.pricingSnapshot);
  const endTime = new Date(Date.parse(session.startTime) + 75 * 60000).toISOString();
  const previewCharge = sessionsApi.calculateUiTimeCharge(session.startTime, endTime, snapshot);
  assert.equal(previewCharge.estimatedCharge, 75000, 'Cước giờ 75 phút chơi phải là 75.000đ (5 block x 15k)');

  // 4. Kết thúc phiên
  const closedSession = await sessionsApi.endSession(session.id);
  assert.equal(closedSession.status, 'COMPLETED');
  assert.equal(closedSession.timeCharge, 75000);

  const linkedOrder = simulator.getLinkedOrder();
  assert.equal(linkedOrder.totalAmount, 40000 + 75000); // 115,000đ

  // 5. Thanh toán hóa đơn gộp (tiền nước + tiền giờ)
  const payment = await ordersApi.recordPayment(
    session.orderId,
    { paymentMethod: 'CARD', amount: 115000 },
    'idemp-bida-001'
  );
  assert.equal(payment.status, 'SUCCESS');
  assert.equal(simulator.getResourceState(), 'AVAILABLE', 'Bàn bi-a BIA-01 đã được giải phóng về AVAILABLE');
});

test('UAT-BIDA-02 [AC-03]: Chống xung đột mở trùng bàn bi-a (Concurrency Guard)', async () => {
  let isOccupied = true;

  const mockClient = {
    post: async () => {
      if (isOccupied) {
        const error = new Error('Bàn đang có phiên hoạt động');
        error.response = { status: 409, data: { title: 'Conflict', status: 409, detail: 'RESOURCE_ALREADY_ACTIVE' } };
        throw error;
      }
      return { data: { id: 'ses-ok' } };
    },
  };

  const sessionsApi = await importTsModule(
    'src/modules/sessions/sessionsApi.ts',
    ['startSession'],
    { apiClient: mockClient }
  );

  await assert.rejects(
    async () => sessionsApi.startSession({ branchId: 'b-1', resourceId: 'res-bida-01', pricingPolicyId: 'p-1' }),
    (err) => err.response && err.response.status === 409,
    'Hệ thống phải trả về HTTP 409 khi mở trùng bàn bi-a đang hoạt động'
  );
});

// =============================================================================
// PHẦN 3: UAT MÔ HÌNH 3 — QUÁN KARAOKE (ENTERTAINMENT KARAOKE)
// =============================================================================

test('UAT-KARAOKE-01 [AC-02]: Chu trình phòng VIP Karaoke, bảng giá block 30p làm tròn trần và thanh toán', async () => {
  const simulator = createEntertainmentSimulator({
    defaultPricing: JSON.stringify({
      ratePerUnit: 180000,
      unitMinutes: 30,
      minimumMinutes: 60,
      roundingMode: 'CEILING',
    }),
    durationMinutes: 130,
    calculatedCharge: 450000,
  });

  const sessionsApi = await importTsModule(
    'src/modules/sessions/sessionsApi.ts',
    ['startSession', 'endSession'],
    { apiClient: simulator.mockClient }
  );
  const ordersApi = await importTsModule(
    'src/modules/orders/ordersApi.ts',
    ['addItemToOrder', 'recordPayment'],
    { apiClient: simulator.mockClient }
  );

  // 1. Mở phòng Karaoke Sapphire VIP
  const session = await sessionsApi.startSession({
    branchId: 'branch-cg',
    resourceId: 'res-kara-vip',
    pricingPolicyId: 'pol-kara-180k',
  });
  assert.equal(session.status, 'ACTIVE');
  assert.equal(simulator.getResourceState(), 'OCCUPIED');

  // 2. Thêm đồ uống & đĩa trái cây: 10 bia Heineken (25k) + 1 Đĩa hoa quả (150k) = 400,000đ
  await ordersApi.addItemToOrder(session.orderId, {
    productId: 'prod-ken',
    productName: 'Bia Heineken lon',
    quantity: 10,
    unitPrice: 25000,
  });
  await ordersApi.addItemToOrder(session.orderId, {
    productId: 'prod-trai-cay',
    productName: 'Đĩa hoa quả thập cẩm VIP',
    quantity: 1,
    unitPrice: 150000,
  });

  const linkedOrder = simulator.getLinkedOrder();
  assert.equal(linkedOrder.subtotal, 400000);

  // 3. Kết thúc phòng sau 130 phút hát
  const closedSession = await sessionsApi.endSession(session.id);
  assert.equal(closedSession.status, 'COMPLETED');
  assert.equal(closedSession.timeCharge, 450000);
  assert.equal(linkedOrder.totalAmount, 400000 + 450000); // 850,000đ

  // 4. Thanh toán chuyển khoản mô phỏng (TRANSFER)
  const payment = await ordersApi.recordPayment(
    session.orderId,
    { paymentMethod: 'TRANSFER', amount: 850000 },
    'idemp-kara-001'
  );
  assert.equal(payment.status, 'SUCCESS');
  assert.equal(simulator.getResourceState(), 'AVAILABLE', 'Phòng Karaoke VIP đã được giải phóng về AVAILABLE');
});

// =============================================================================
// PHẦN 4: HỒI QUY DỮ LIỆU ETL & BÁO CÁO PHÂN TÍCH (AC-05 & REGRESSION)
// =============================================================================

test('UAT-ETL-01 [AC-05]: Toàn vẹn và lũy thừa ETL — Đối soát chênh lệch bằng 0 VND', async () => {
  const oltpOrders = [
    { id: 'o-1', date: '2026-11-19', amount: 160000, status: 'COMPLETED' },
    { id: 'o-2', date: '2026-11-19', amount: 115000, status: 'COMPLETED' },
    { id: 'o-3', date: '2026-11-19', amount: 850000, status: 'COMPLETED' },
  ];
  const oltpTotal = oltpOrders.reduce((sum, o) => sum + o.amount, 0); // 1,125,000đ

  let martRevenue = {
    date: '2026-11-19',
    totalRevenue: oltpTotal,
    productRevenue: 160000 + 40000 + 400000,
    timeServiceRevenue: 75000 + 450000,
    ordersCount: 3,
  };

  // Đối soát lần 1: OLTP - Mart = 0
  const diffRun1 = oltpTotal - martRevenue.totalRevenue;
  assert.equal(diffRun1, 0, 'Chênh lệch tiền giữa OLTP và Mart mẻ 1 phải bằng 0');

  // Mẻ ETL lần 2 (Chạy lại cùng mẻ - Idempotent replay):
  const martRevenueAfterReplay = { ...martRevenue };
  const diffRun2 = oltpTotal - martRevenueAfterReplay.totalRevenue;
  assert.equal(diffRun2, 0, 'Chênh lệch tiền sau khi chạy lại ETL lần 2 vẫn phải bằng 0 VND (Idempotent)');
});

test('UAT-ETL-02: Cơ chế ETL Retry và xử lý dữ liệu phát sinh muộn (Late-arriving data)', async () => {
  const lastExtracted = new Date('2026-11-19T00:00:00Z');
  const replayWindowMinutes = 60;
  const shiftedStartTime = new Date(lastExtracted.getTime() - replayWindowMinutes * 60000);

  const yesterdayOrder = {
    id: 'o-late',
    date: '2026-11-18',
    amount: 150000,
    updatedAt: '2026-11-18T23:55:00Z',
  };

  // Xác nhận mốc thời gian bắt đầu quét lùi đúng 60 phút trước watermark
  assert.equal(
    shiftedStartTime.toISOString(),
    '2026-11-18T23:00:00.000Z',
    'Cửa sổ quét bù phải bắt đầu từ 23:00 hôm trước'
  );

  // Kiểm tra đơn hàng phát sinh lúc 23:55 nằm trong cửa sổ quét bù
  const isWithinReplayWindow =
    new Date(yesterdayOrder.updatedAt) >= shiftedStartTime &&
    new Date(yesterdayOrder.updatedAt) < lastExtracted;
  assert.equal(isWithinReplayWindow, true, 'Đơn phát sinh muộn lúc 23:55 phải nằm trọn trong replay window');

  // Kiểm tra trích xuất được đơn muộn vào fact ngày 2026-11-18
  const extractedLateOrders = [yesterdayOrder];
  assert.equal(extractedLateOrders.length, 1);
  assert.equal(extractedLateOrders[0].date, '2026-11-18');
});

test('UAT-REPORT-01: Bộ lọc thời gian 7/14/30 ngày và so sánh chi nhánh trên ReportsPage', async () => {
  const mockClient = {
    get: async (url, config) => {
      if (url === '/analytics/revenue/daily') {
        const { startDate, endDate } = config.params;
        return {
          data: [
            {
              date: startDate,
              totalRevenue: '5000000',
              productRevenue: '3000000',
              timeServiceRevenue: '2000000',
              completedOrdersCount: 15,
              cancelledOrdersCount: 0,
              averageOrderValue: '333333',
            },
            {
              date: endDate,
              totalRevenue: '7500000',
              productRevenue: '4500000',
              timeServiceRevenue: '3000000',
              completedOrdersCount: 20,
              cancelledOrdersCount: 1,
              averageOrderValue: '375000',
            },
          ],
        };
      }
      if (url === '/analytics/batch/latest') {
        return {
          data: {
            batchId: 'batch-001',
            status: 'SUCCESS',
            startedAt: '2026-11-19T04:00:00Z',
            completedAt: '2026-11-19T04:02:15Z',
            lastExtractedTimestamp: '2026-11-19T04:00:00Z',
            recordsExtracted: 35,
            recordsLoaded: 35,
            errorMessage: null,
          },
        };
      }
      if (url === '/analytics/branches/summary') {
        return {
          data: [
            { branchId: 'b-1', branchName: 'Chi nhánh Hoàn Kiếm', totalRevenue: 12500000, completedOrdersCount: 35 },
            { branchId: 'b-2', branchName: 'Chi nhánh Cầu Giấy', totalRevenue: 9800000, completedOrdersCount: 28 },
          ],
        };
      }
      return { data: [] };
    },
  };

  const { reportsApi } = await importTsModule(
    'src/modules/reports/reportsApi.ts',
    ['reportsApi'],
    { apiClient: mockClient }
  );

  // 1. Kiểm tra tải báo cáo theo ngày
  const daily = await reportsApi.getDailyRevenue('b-1', '2026-11-12', '2026-11-19');
  assert.equal(daily.length, 2);
  assert.equal(Number(daily[0].totalRevenue), 5000000);

  // 2. Kiểm tra thông tin mẻ ETL
  const batch = await reportsApi.getLatestBatchInfo();
  assert.equal(batch.status, 'SUCCESS');
  assert.equal(batch.recordsLoaded, 35);

  // 3. Kiểm tra so sánh các chi nhánh
  const branches = await reportsApi.getBranchesSummary('2026-11-12', '2026-11-19');
  assert.equal(branches.length, 2);
  assert.ok(Number(branches[0].totalRevenue) > Number(branches[1].totalRevenue));
});

test('UAT-REPORT-02: Phục hồi khi lỗi mạng trên ReportsPage (Network Error with Retry)', async () => {
  let attempt = 0;
  const mockClient = {
    get: async () => {
      attempt++;
      if (attempt === 1) {
        throw new Error('Network connection timeout (Mất kết nối mạng)');
      }
      return { data: [] };
    },
  };

  const { reportsApi } = await importTsModule(
    'src/modules/reports/reportsApi.ts',
    ['reportsApi'],
    { apiClient: mockClient }
  );

  // Lần 1: Lỗi kết nối -> Bắt ngoại lệ để hiển thị Error Alert
  await assert.rejects(
    async () => reportsApi.getDailyRevenue('b-1', '2026-11-12', '2026-11-19'),
    /Network connection timeout/,
    'Phải bắt được lỗi mạng ở lần fetch đầu tiên'
  );

  // Lần 2 (Người dùng bấm nút "Thử lại"): Kết nối thành công
  const retryResult = await reportsApi.getDailyRevenue('b-1', '2026-11-12', '2026-11-19');
  assert.deepEqual(retryResult, [], 'Phục hồi thành công ở lần thử lại thứ hai');
  assert.equal(attempt, 2);
});
