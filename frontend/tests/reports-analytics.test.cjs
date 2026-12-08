const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function stripTypes(file) {
  const { transformWithOxc } = await import('vite');
  return (await transformWithOxc(fs.readFileSync(file, 'utf8'), file)).code;
}

async function loadReportsApi(mockApiClient) {
  const code = (await stripTypes('src/modules/reports/reportsApi.ts'))
    .replace(/import .* from ["'].*["'];/g, '')
    .replace(/export /g, '') +
    '\nmodule.exports = { reportsApi };';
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

test('reportsApi.getDailyRevenue calls GET /analytics/revenue/daily with correct params', async () => {
  let requestedUrl = '';
  let requestedParams = null;
  const mockClient = {
    get: async (url, config) => {
      requestedUrl = url;
      requestedParams = config?.params;
      return {
        data: [
          {
            date: '2026-11-15',
            totalRevenue: 500000,
            productRevenue: 350000,
            timeServiceRevenue: 150000,
            completedOrdersCount: 10,
            cancelledOrdersCount: 1,
            averageOrderValue: 50000,
          },
        ],
      };
    },
  };

  const { reportsApi } = await loadReportsApi(mockClient);
  const data = await reportsApi.getDailyRevenue('branch-01', '2026-11-10', '2026-11-15');

  assert.equal(requestedUrl, '/analytics/revenue/daily');
  assert.equal(requestedParams.branchId, 'branch-01');
  assert.equal(requestedParams.startDate, '2026-11-10');
  assert.equal(requestedParams.endDate, '2026-11-15');
  assert.equal(data.length, 1);
  assert.equal(data[0].totalRevenue, 500000);
});

test('reportsApi.getTopProducts calls GET /analytics/products/top with limit', async () => {
  let requestedUrl = '';
  let requestedParams = null;
  const mockClient = {
    get: async (url, config) => {
      requestedUrl = url;
      requestedParams = config?.params;
      return {
        data: [
          {
            productId: 'p-01',
            productName: 'Cà phê muối',
            productCode: 'CF-01',
            quantitySold: 40,
            totalRevenue: 1200000,
          },
        ],
      };
    },
  };

  const { reportsApi } = await loadReportsApi(mockClient);
  const data = await reportsApi.getTopProducts('branch-01', '2026-11-10', '2026-11-15', 5);

  assert.equal(requestedUrl, '/analytics/products/top');
  assert.equal(requestedParams.branchId, 'branch-01');
  assert.equal(requestedParams.startDate, '2026-11-10');
  assert.equal(requestedParams.endDate, '2026-11-15');
  assert.equal(requestedParams.limit, 5);
  assert.equal(data.length, 1);
  assert.equal(data[0].productName, 'Cà phê muối');
});

test('reportsApi.getResourceUtilization calls GET /analytics/resources/utilization', async () => {
  let requestedUrl = '';
  let requestedParams = null;
  const mockClient = {
    get: async (url, config) => {
      requestedUrl = url;
      requestedParams = config?.params;
      return {
        data: [
          {
            resourceId: 'res-01',
            resourceName: 'Bàn Bida 01',
            resourceType: 'BILLIARDS_TABLE',
            totalAvailableHours: 96,
            totalOccupiedHours: 48,
            occupancyRatePercentage: 50.0,
            sessionCount: 12,
          },
        ],
      };
    },
  };

  const { reportsApi } = await loadReportsApi(mockClient);
  const data = await reportsApi.getResourceUtilization('branch-01', '2026-11-10', '2026-11-15');

  assert.equal(requestedUrl, '/analytics/resources/utilization');
  assert.equal(requestedParams.branchId, 'branch-01');
  assert.equal(requestedParams.startDate, '2026-11-10');
  assert.equal(requestedParams.endDate, '2026-11-15');
  assert.equal(data[0].occupancyRatePercentage, 50.0);
});

test('reportsApi.getLatestBatchInfo handles 204 or null cleanly without exception', async () => {
  let mockClient = {
    get: async () => ({ status: 204, data: null }),
  };

  let { reportsApi } = await loadReportsApi(mockClient);
  let batch = await reportsApi.getLatestBatchInfo();
  assert.equal(batch, null);

  mockClient = {
    get: async () => ({
      status: 200,
      data: {
        batchId: 'batch-1',
        startedAt: '2026-11-18T10:00:00Z',
        completedAt: '2026-11-18T10:02:00Z',
        status: 'SUCCESS',
        recordsLoaded: 100,
      },
    }),
  };

  ({ reportsApi } = await loadReportsApi(mockClient));
  batch = await reportsApi.getLatestBatchInfo();
  assert.equal(batch.status, 'SUCCESS');
  assert.equal(batch.recordsLoaded, 100);
});

test('reportsApi.getBranchesSummary calls GET /analytics/branches/summary', async () => {
  let requestedUrl = '';
  let requestedParams = null;
  const mockClient = {
    get: async (url, config) => {
      requestedUrl = url;
      requestedParams = config?.params;
      return {
        data: [
          {
            branchId: 'b-01',
            branchName: 'Chi nhánh Quận 1',
            totalRevenue: 25000000,
            completedOrdersCount: 200,
          },
        ],
      };
    },
  };

  const { reportsApi } = await loadReportsApi(mockClient);
  const summary = await reportsApi.getBranchesSummary('2026-11-10', '2026-11-15');

  assert.equal(requestedUrl, '/analytics/branches/summary');
  assert.equal(requestedParams.startDate, '2026-11-10');
  assert.equal(requestedParams.endDate, '2026-11-15');
  assert.equal(summary.length, 1);
  assert.equal(summary[0].branchName, 'Chi nhánh Quận 1');
});

test('reportsApi.getDailyPaymentMethodRevenue calls GET /analytics/revenue/payment-methods with correct params', async () => {
  let requestedUrl = '';
  let requestedParams = null;
  const mockClient = {
    get: async (url, config) => {
      requestedUrl = url;
      requestedParams = config?.params;
      return {
        data: [
          {
            date: '2026-11-15',
            cashRevenue: 200000,
            cashCount: 4,
            transferRevenue: 350000,
            transferCount: 3,
            cardRevenue: 150000,
            cardCount: 2,
            totalRevenue: 700000,
            totalCount: 9,
          },
        ],
      };
    },
  };

  const { reportsApi } = await loadReportsApi(mockClient);
  const rows = await reportsApi.getDailyPaymentMethodRevenue('branch-01', '2026-11-10', '2026-11-15');

  assert.equal(requestedUrl, '/analytics/revenue/payment-methods');
  assert.equal(requestedParams.branchId, 'branch-01');
  assert.equal(requestedParams.startDate, '2026-11-10');
  assert.equal(requestedParams.endDate, '2026-11-15');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].cashRevenue, 200000);
  assert.equal(rows[0].transferRevenue, 350000);
  assert.equal(rows[0].cardRevenue, 150000);
  assert.equal(rows[0].totalCount, 9);
});
