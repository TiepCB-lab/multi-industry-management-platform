const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let server;
let modules;

async function pages() {
  if (!modules) {
    const { createServer } = await import('vite');
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
    const [auth, catalog, resources, query, router] = await Promise.all([
      server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
      server.ssrLoadModule('/src/modules/catalog/CatalogPage.tsx'),
      server.ssrLoadModule('/src/modules/resources/ResourcesPage.tsx'),
      import('@tanstack/react-query'),
      import('react-router-dom'),
    ]);
    modules = { ...auth, ...catalog, ...resources, ...query, ...router };
  }
  return modules;
}

after(async () => { if (server) await server.close(); delete global.localStorage; });

async function renderPage(page, branchId, seed) {
  const { AuthProvider, CatalogPage, ResourcesPage, QueryClient, QueryClientProvider, MemoryRouter } = await pages();
  const session = { accessToken: 'test-token', expiresAt: Date.now() + 60_000, username: 'owner', fullName: 'Owner', tenantId: 'tenant-a', branchIds: ['branch-a', 'branch-b'], activeBranchId: branchId };
  global.localStorage = { getItem: () => JSON.stringify(session) };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } });
  if (seed) await seed(client);
  const component = page === 'catalog' ? CatalogPage : ResourcesPage;
  return renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(AuthProvider, null,
      React.createElement(MemoryRouter, null, React.createElement(component)))));
}

test('catalog and resources show loading and server empty states', async () => {
  assert.match(await renderPage('catalog', 'branch-a'), /Đang tải danh mục/);
  assert.match(await renderPage('resources', 'branch-a'), /Đang tải bàn\/phòng/);
  assert.match(await renderPage('catalog', 'branch-a', client => client.setQueryData(['catalog', 'tenant-a'], [])), /Chưa có sản phẩm hoặc dịch vụ/);
  assert.match(await renderPage('resources', 'branch-a', client => client.setQueryData(['resources', 'tenant-a', 'branch-a'], [])), /Chi nhánh chưa có bàn\/phòng/);
});

test('catalog editing follows current role and displays fractional prices', async () => {
  const seed = role => client => {
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: [role] });
    client.setQueryData(['catalog', 'tenant-a'], [{ id: 'item', code: 'TEA', name: 'Trà', category: 'Nước', unit: 'ly', basePrice: 125.5, itemType: 'PRODUCT', isActive: true }]);
  };
  const owner = await renderPage('catalog', 'branch-a', seed('ROLE_BUSINESS_OWNER'));
  const staff = await renderPage('catalog', 'branch-a', seed('ROLE_STAFF'));
  assert.match(owner, /Thêm mặt hàng/);
  assert.match(owner, /> Sửa</);
  assert.match(owner, /> Xóa</);
  assert.match(owner, /125,5/);
  assert.doesNotMatch(staff, /Thêm mặt hàng|> Sửa<|> Xóa</);
  assert.match(staff, /125,5/);
});

test('resource page reads only the currently selected branch cache', async () => {
  const seed = client => {
    client.setQueryData(['resources', 'tenant-a', 'branch-a'], [{ id: 'a', code: 'A', name: 'Bàn chi nhánh A', resourceType: 'TABLE_FNB', capacity: 4, status: 'AVAILABLE' }]);
    client.setQueryData(['resources', 'tenant-a', 'branch-b'], [{ id: 'b', code: 'B', name: 'Bàn chi nhánh B', resourceType: 'TABLE_FNB', capacity: 4, status: 'AVAILABLE' }]);
  };
  const branchA = await renderPage('resources', 'branch-a', seed);
  const branchB = await renderPage('resources', 'branch-b', seed);
  assert.match(branchA, /Bàn chi nhánh A/);
  assert.doesNotMatch(branchA, /Bàn chi nhánh B/);
  assert.match(branchB, /Bàn chi nhánh B/);
  assert.doesNotMatch(branchB, /Bàn chi nhánh A/);
});

test('resource labels follow the industry returned by the server', async () => {
  for (const [type, noun] of [['TABLE_FNB', 'bàn'], ['TABLE_BILLIARDS', 'bàn'], ['ROOM_KARAOKE', 'phòng']]) {
    const html = await renderPage('resources', 'branch-a', client => {
      client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_BUSINESS_OWNER'] });
      client.setQueryData(['allowed-resource-type', 'tenant-a'], type);
      client.setQueryData(['resources', 'tenant-a', 'branch-a'], []);
    });
    assert.match(html, new RegExp(`Quản lý ${noun}`));
    assert.match(html, new RegExp(`Thêm ${noun}`));
    assert.match(html, new RegExp(`Chi nhánh chưa có ${noun}`));
  }
});

test('resource management actions follow current role', async () => {
  const seed = role => client => {
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: [role] });
    client.setQueryData(['allowed-resource-type', 'tenant-a'], 'TABLE_FNB');
    client.setQueryData(['resources', 'tenant-a', 'branch-a'], [{ id: 'a', code: 'A', name: 'Bàn A', resourceType: 'TABLE_FNB', capacity: 4, status: 'AVAILABLE' }]);
  };
  for (const role of ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER']) {
    const html = await renderPage('resources', 'branch-a', seed(role));
    assert.match(html, /Thêm bàn/);
    assert.match(html, /> Sửa</);
  }
  for (const role of ['ROLE_STAFF', 'ROLE_CASHIER']) {
    const html = await renderPage('resources', 'branch-a', seed(role));
    assert.match(html, /Bàn A/);
    assert.doesNotMatch(html, /Thêm bàn|> Sửa</);
  }
});

test('both pages show a retryable error when the server request fails', async () => {
  const fail = key => async client => {
    await client.fetchQuery({ queryKey: key, queryFn: async () => { throw new Error('Máy chủ không khả dụng'); }, retry: false }).catch(() => {});
  };
  const catalog = await renderPage('catalog', 'branch-a', fail(['catalog', 'tenant-a']));
  const resources = await renderPage('resources', 'branch-a', fail(['resources', 'tenant-a', 'branch-a']));
  for (const html of [catalog, resources]) {
    assert.match(html, /Máy chủ không khả dụng/);
    assert.match(html, /Thử lại/);
  }
});

test('a late branch A response cannot replace branch B cache', async () => {
  const { QueryClient } = await pages();
  const client = new QueryClient();
  let resolveA;
  const requestA = client.fetchQuery({ queryKey: ['resources', 'tenant-a', 'branch-a'], queryFn: () => new Promise(resolve => { resolveA = resolve; }) });
  await client.fetchQuery({ queryKey: ['resources', 'tenant-a', 'branch-b'], queryFn: async () => ['branch-b'] });
  resolveA(['branch-a']);
  await requestA;
  assert.deepEqual(client.getQueryData(['resources', 'tenant-a', 'branch-b']), ['branch-b']);
  assert.deepEqual(client.getQueryData(['resources', 'tenant-a', 'branch-a']), ['branch-a']);
});

test('resource page opens in card view by default, moves zone management to a modal button, and exposes quick open cues', async () => {
  const seed = role => client => {
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: [role] });
    client.setQueryData(['allowed-resource-type', 'tenant-a'], 'ROOM_KARAOKE');
    client.setQueryData(['resource-zones', 'tenant-a', 'branch-a'], {
      revision: 1,
      zones: [{ id: 'z-1', name: 'Tầng trệt', sortOrder: 0 }],
    });
    client.setQueryData(['resources', 'tenant-a', 'branch-a'], [
      { id: 'r-1', code: 'ROOM-01', name: 'Phòng VIP 1', resourceType: 'ROOM_KARAOKE', capacity: 10, status: 'AVAILABLE', zoneId: 'z-1', version: 1 },
      { id: 'r-2', code: 'ROOM-02', name: 'Phòng VIP 2', resourceType: 'ROOM_KARAOKE', capacity: 8, status: 'OCCUPIED', zoneId: 'z-1', version: 1 },
    ]);
  };
  const ownerHtml = await renderPage('resources', 'branch-a', seed('ROLE_BUSINESS_OWNER'));
  assert.match(ownerHtml, /Quản lý khu vực/);
  assert.doesNotMatch(ownerHtml, /Quản lý các khu vực của chi nhánh đang chọn/);
  assert.match(ownerHtml, /resource-grid/);
  assert.match(ownerHtml, /Mở phiên/);
  assert.match(ownerHtml, /Xem phiên/);
  assert.match(ownerHtml, /Tầng trệt/);

  const cashierHtml = await renderPage('resources', 'branch-a', seed('ROLE_CASHIER'));
  assert.doesNotMatch(cashierHtml, /Quản lý khu vực/);
  assert.match(cashierHtml, /Mở phiên/);
});
