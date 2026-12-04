const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let server;
after(async () => {
  if (server) await server.close();
  delete global.localStorage;
});

async function getServer() {
  if (!server) {
    const { createServer } = await import('vite');
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  }
  return server;
}

function setAuthSession(roleSession) {
  global.localStorage = {
    getItem: (key) => (key === 'mimp.auth.session.v1' ? JSON.stringify(roleSession) : null),
  };
}

test('ReportsPage, SessionsPage, OrdersPage do not import or call useWorkspace mock store', () => {
  for (const relPath of [
    'src/modules/reports/ReportsPage.tsx',
    'src/modules/sessions/SessionsPage.tsx',
    'src/modules/orders/OrdersPage.tsx',
  ]) {
    const content = fs.readFileSync(relPath, 'utf8');
    assert.doesNotMatch(content, /\buseWorkspace\b/, `${relPath} must not use useWorkspace mock store`);
  }

  const appContent = fs.readFileSync('src/app/App.tsx', 'utf8');
  assert.doesNotMatch(appContent, /PendingIntegration/, 'App.tsx must mount real Member 2 pages instead of PendingIntegration');
  assert.match(appContent, /<SessionsPage\s*\/>/);
  assert.match(appContent, /<OrdersPage\s*\/>/);
  assert.match(appContent, /<ReportsPage\s*\/>/);
});

test('ReportsPage enforces ROLE_BUSINESS_OWNER / ROLE_BRANCH_MANAGER access control', async () => {
  const vite = await getServer();
  const [auth, reportsMod, query, router] = await Promise.all([
    vite.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
    vite.ssrLoadModule('/src/modules/reports/ReportsPage.tsx'),
    import('@tanstack/react-query'),
    import('react-router-dom'),
  ]);

  const session = {
    accessToken: 'token-1',
    expiresAt: Date.now() + 60_000,
    username: 'user1',
    fullName: 'User One',
    tenantId: 'tenant-1',
    branchIds: ['branch-1'],
    activeBranchId: 'branch-1',
  };
  setAuthSession(session);

  const client = new query.QueryClient();
  const renderReports = () =>
    renderToStaticMarkup(
      React.createElement(
        query.QueryClientProvider,
        { client },
        React.createElement(
          auth.AuthProvider,
          null,
          React.createElement(router.MemoryRouter, null, React.createElement(reportsMod.ReportsPage))
        )
      )
    );

  assert.match(renderReports(), /Đang kiểm tra quyền truy cập/);

  for (const role of ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER']) {
    client.setQueryData(['profile', 'tenant-1', 'user1'], { roles: [role] });
    client.setQueryData(['branches', 'tenant-1'], [{ id: 'branch-1', name: 'Chi nhánh Trung tâm' }]);
    const html = renderReports();
    assert.match(html, /Chi nhánh Trung tâm/);
    assert.match(html, /Xuất CSV/);
    assert.doesNotMatch(html, /Mộc &amp; Co\.|Chi nhánh dữ liệu mẫu/);
  }

  for (const role of ['ROLE_CASHIER', 'ROLE_STAFF', 'ROLE_SYSTEM_ADMIN']) {
    client.setQueryData(['profile', 'tenant-1', 'user1'], { roles: [role] });
    const html = renderReports();
    assert.match(html, /chỉ dành cho chủ doanh nghiệp và quản lý chi nhánh/);
    assert.doesNotMatch(html, /Xuất CSV/);
  }
});

test('SessionsPage & OrdersPage enforce RBAC, activeBranchId presence, and FNB guard', async () => {
  const vite = await getServer();
  const [auth, sessionsMod, ordersMod, query, router] = await Promise.all([
    vite.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
    vite.ssrLoadModule('/src/modules/sessions/SessionsPage.tsx'),
    vite.ssrLoadModule('/src/modules/orders/OrdersPage.tsx'),
    import('@tanstack/react-query'),
    import('react-router-dom'),
  ]);

  const session = {
    accessToken: 'token-2',
    expiresAt: Date.now() + 60_000,
    username: 'staff1',
    fullName: 'Staff One',
    tenantId: 'tenant-2',
    branchIds: ['branch-2'],
    activeBranchId: 'branch-2',
  };
  setAuthSession(session);

  const client = new query.QueryClient();
  const renderPage = (Comp) =>
    renderToStaticMarkup(
      React.createElement(
        query.QueryClientProvider,
        { client },
        React.createElement(
          auth.AuthProvider,
          null,
          React.createElement(router.MemoryRouter, null, React.createElement(Comp))
        )
      )
    );

  client.setQueryData(['profile', 'tenant-2', 'staff1'], { roles: ['ROLE_SYSTEM_ADMIN'] });
  assert.match(renderPage(sessionsMod.SessionsPage), /không có quyền vận hành phiên sử dụng/);
  assert.match(renderPage(ordersMod.OrdersPage), /không có quyền bán hàng hoặc xử lý đơn hàng/);

  client.setQueryData(['profile', 'tenant-2', 'staff1'], { roles: ['ROLE_STAFF'] });
  client.setQueryData(['allowed-resource-type', 'tenant-2'], 'TABLE_FNB');
  const fnbSessionsHtml = renderPage(sessionsMod.SessionsPage);
  assert.match(fnbSessionsHtml, /F&amp;B \/ Nhà hàng/);
  assert.doesNotMatch(fnbSessionsHtml, /Mở phiên mới/);

  client.setQueryData(['allowed-resource-type', 'tenant-2'], 'TABLE_BILLIARDS');
  const billiardSessionsHtml = renderPage(sessionsMod.SessionsPage);
  assert.match(billiardSessionsHtml, /Mở phiên mới/);

  client.setQueryData(['branches', 'tenant-2'], [{ id: 'branch-2', name: 'Chi nhánh Bi-a' }]);
  const ordersHtml = renderPage(ordersMod.OrdersPage);
  assert.match(ordersHtml, /Tạo đơn/);
});
