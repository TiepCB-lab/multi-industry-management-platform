const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function stripTypes(file) {
  const { transformWithOxc } = await import('vite');
  return (await transformWithOxc(fs.readFileSync(file, 'utf8'), file)).code;
}

async function loadCatalogApi(mockApiClient) {
  const code = (await stripTypes('src/modules/catalog/catalogApi.ts'))
    .replace(/import .* from ["'].*["'];/g, '')
    .replace(/export /g, '') +
    '\nmodule.exports = { listCatalogItems, getCatalogItem, createCatalogItem, updateCatalogItem, deactivateCatalogItem };';
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    apiClient: mockApiClient,
    Promise,
  });
  return module.exports;
}

async function loadResourcesApi(mockApiClient) {
  const code = (await stripTypes('src/modules/resources/resourcesApi.ts'))
    .replace(/import .* from ["'].*["'];/g, '')
    .replace(/export /g, '') +
    '\nmodule.exports = { listResources, getResource, createResource, updateResource, deleteResource };';
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    apiClient: mockApiClient,
    Promise,
  });
  return module.exports;
}

// ----------------- CATALOG API TESTS -----------------

test('listCatalogItems sends GET to /catalog/items', async () => {
  let requestedUrl = '';
  const mockClient = {
    get: async (url) => {
      requestedUrl = url;
      return {
        data: [
          { id: 'cat-1', code: 'PHO_BO', name: 'Phở bò tái nạm', basePrice: 55000, isActive: true },
          { id: 'cat-2', code: 'CAFE_SUA', name: 'Cà phê sữa đá', basePrice: 35000, isActive: true },
        ],
      };
    },
  };

  const api = await loadCatalogApi(mockClient);
  const items = await api.listCatalogItems();

  assert.equal(requestedUrl, '/catalog/items');
  assert.equal(items.length, 2);
  assert.equal(items[0].code, 'PHO_BO');
  assert.equal(items[1].name, 'Cà phê sữa đá');
});

test('createCatalogItem sends POST to /catalog/items with payload', async () => {
  let requestedUrl = '';
  let requestedBody = null;
  const mockClient = {
    post: async (url, body) => {
      requestedUrl = url;
      requestedBody = body;
      return { data: { id: 'cat-new-1', ...body } };
    },
  };

  const api = await loadCatalogApi(mockClient);
  const payload = {
    code: 'TRA_DAO',
    name: 'Trà đào cam sả',
    category: 'Trà & Giải khát',
    unit: 'ly',
    basePrice: 45000,
    itemType: 'PRODUCT',
    isActive: true,
  };
  const result = await api.createCatalogItem(payload);

  assert.equal(requestedUrl, '/catalog/items');
  assert.equal(requestedBody.code, 'TRA_DAO');
  assert.equal(requestedBody.basePrice, 45000);
  assert.equal(result.id, 'cat-new-1');
  assert.equal(result.name, 'Trà đào cam sả');
});

test('updateCatalogItem sends PUT to /catalog/items/:id', async () => {
  let requestedUrl = '';
  let requestedBody = null;
  const mockClient = {
    put: async (url, body) => {
      requestedUrl = url;
      requestedBody = body;
      return { data: { id: 'cat-100', ...body } };
    },
  };

  const api = await loadCatalogApi(mockClient);
  const payload = {
    code: 'PHO_BO_DB',
    name: 'Phở bò đặc biệt',
    category: 'Món ăn',
    unit: 'bát',
    basePrice: 65000,
    itemType: 'PRODUCT',
    isActive: true,
  };
  const result = await api.updateCatalogItem('cat-100', payload);

  assert.equal(requestedUrl, '/catalog/items/cat-100');
  assert.equal(requestedBody.name, 'Phở bò đặc biệt');
  assert.equal(result.basePrice, 65000);
});

test('deactivateCatalogItem sends DELETE to /catalog/items/:id', async () => {
  let requestedUrl = '';
  const mockClient = {
    delete: async (url) => {
      requestedUrl = url;
      return { data: null };
    },
  };

  const api = await loadCatalogApi(mockClient);
  await api.deactivateCatalogItem('cat-to-remove');

  assert.equal(requestedUrl, '/catalog/items/cat-to-remove');
});

// ----------------- RESOURCE API TESTS -----------------

test('listResources sends GET to /resources with branchId and filter query params', async () => {
  let requestedUrl = '';
  let requestedParams = null;
  const mockClient = {
    get: async (url, config) => {
      requestedUrl = url;
      requestedParams = config?.params;
      return {
        data: [
          { id: 'res-1', code: 'BAN-01', name: 'Bàn ăn 01', resourceType: 'TABLE_FNB', status: 'AVAILABLE' },
        ],
      };
    },
  };

  const api = await loadResourcesApi(mockClient);
  const result = await api.listResources('branch-uuid-001', 'AVAILABLE', 'TABLE_FNB');

  assert.equal(requestedUrl, '/resources');
  assert.equal(requestedParams.branchId, 'branch-uuid-001');
  assert.equal(requestedParams.status, 'AVAILABLE');
  assert.equal(requestedParams.resourceType, 'TABLE_FNB');
  assert.equal(result.length, 1);
  assert.equal(result[0].code, 'BAN-01');
});

test('createResource sends POST to /resources with branchId, capacity, and resourceType', async () => {
  let requestedUrl = '';
  let requestedBody = null;
  const mockClient = {
    post: async (url, body) => {
      requestedUrl = url;
      requestedBody = body;
      return { data: { id: 'res-new-billiards', ...body } };
    },
  };

  const api = await loadResourcesApi(mockClient);
  const payload = {
    branchId: 'branch-cau-giay',
    code: 'BIA-01',
    name: 'Bàn Bi-a Lỗ 01',
    resourceType: 'TABLE_BILLIARDS',
    capacity: 4,
    status: 'AVAILABLE',
  };
  const result = await api.createResource(payload);

  assert.equal(requestedUrl, '/resources');
  assert.equal(requestedBody.code, 'BIA-01');
  assert.equal(requestedBody.resourceType, 'TABLE_BILLIARDS');
  assert.equal(result.id, 'res-new-billiards');
});

test('updateResource sends PUT to /resources/:id and deleteResource sends DELETE', async () => {
  let putUrl = '';
  let putBody = null;
  let deleteUrl = '';
  const mockClient = {
    put: async (url, body) => {
      putUrl = url;
      putBody = body;
      return { data: { id: 'res-karaoke-1', ...body } };
    },
    delete: async (url) => {
      deleteUrl = url;
      return { data: null };
    },
  };

  const api = await loadResourcesApi(mockClient);
  const updatePayload = {
    branchId: 'branch-cau-giay',
    code: 'KARA-VIP1',
    name: 'Phòng Karaoke Sapphire VIP',
    resourceType: 'ROOM_KARAOKE',
    capacity: 15,
    status: 'MAINTENANCE',
  };

  const updated = await api.updateResource('res-karaoke-1', updatePayload);
  assert.equal(putUrl, '/resources/res-karaoke-1');
  assert.equal(updated.name, 'Phòng Karaoke Sapphire VIP');
  assert.equal(updated.capacity, 15);

  await api.deleteResource('res-karaoke-1');
  assert.equal(deleteUrl, '/resources/res-karaoke-1');
});

