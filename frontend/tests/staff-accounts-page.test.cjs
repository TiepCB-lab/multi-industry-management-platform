const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let server;
after(async () => { if (server) await server.close(); delete global.localStorage; });

test('employee profiles respect role and selected branch', async () => {
  const { createServer } = await import('vite');
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const [auth, page, query] = await Promise.all([
    server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
    server.ssrLoadModule('/src/modules/team/StaffAccountsPage.tsx'),
    import('@tanstack/react-query'),
  ]);
  const session = { accessToken: 'test', expiresAt: Date.now() + 60000, username: 'owner', fullName: 'Owner', tenantId: 'tenant-a', branchIds: ['branch-a', 'branch-b'], activeBranchId: 'branch-a' };
  global.localStorage = { getItem: () => JSON.stringify(session) };
  const client = new query.QueryClient();
  const render = () => renderToStaticMarkup(React.createElement(query.QueryClientProvider, { client }, React.createElement(auth.AuthProvider, null, React.createElement(page.StaffAccountsPage))));
  client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_STAFF'] });
  assert.match(render(), /Không có quyền quản lý tài khoản/);
  client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_BUSINESS_OWNER'] });
  client.setQueryData(['staff-branches', 'tenant-a', 'owner'], [{ id: 'branch-a', name: 'Chi nhánh A', isActive: true }, { id: 'branch-b', name: 'Chi nhánh B', isActive: true }]);
  client.setQueryData(['staff-accounts', 'tenant-a', 'owner'], [{ id: 'id-a', fullName: 'Thu ngân A', username: 'cashier-a', status: 'ACTIVE', roles: ['ROLE_CASHIER'], branchIds: ['branch-a'], linkedProfile: true }]);
  client.setQueryData(['employee-profiles', 'tenant-a', 'branch-a'], [
    { id: 'a', branchId: 'branch-a', branchIds: ['branch-a'], fullName: 'Thu ngân A', jobTitle: 'Thu ngân', active: true, userId: 'id-a' },
    { id: 'manager', branchId: 'branch-a', branchIds: ['branch-a'], fullName: 'Quản lý A', jobTitle: 'Quản lý chi nhánh', active: true },
    { id: 'new', branchId: 'branch-a', branchIds: ['branch-a'], fullName: 'Thu ngân mới', jobTitle: 'Thu ngân', active: true },
  ]);
  client.setQueryData(['employee-profiles', 'tenant-a', 'branch-b'], [{ id: 'b', branchId: 'branch-b', branchIds: ['branch-b'], fullName: 'Thu ngân B', jobTitle: 'Thu ngân', active: true }]);
  const owner = render();
  assert.match(owner, /Thu ngân A/);
  assert.doesNotMatch(owner, /Thu ngân B/);
  assert.match(owner, /Xem tài khoản/);
  assert.match(owner, /Tạo tài khoản/);
  assert.match(owner, /Xem toàn bộ tài khoản/);
  client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_BRANCH_MANAGER'] });
  const manager = render();
  assert.match(manager, /Thu ngân A/);
  assert.match(manager, /Tạo tài khoản/);
  const managerRow = manager.split('<tr').find(row => row.includes('Quản lý A'));
  assert.ok(managerRow);
  assert.doesNotMatch(managerRow, /Tạo tài khoản|>Sửa</);
  session.activeBranchId = 'branch-b';
  const branchB = render();
  assert.match(branchB, /Thu ngân B/);
  assert.doesNotMatch(branchB, /Thu ngân A/);
  for (const role of ['ROLE_STAFF', 'ROLE_CASHIER']) {
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: [role] });
    const denied = render();
    assert.match(denied, /Không có quyền quản lý tài khoản/);
    assert.doesNotMatch(denied, /Thu ngân A|Thu ngân B/);
  }
});

test('password reset identifies the target account for password managers', async () => {
  if (!server) {
    const { createServer } = await import('vite');
    server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  }
  const { ManageAccountDialog } = await server.ssrLoadModule('/src/modules/team/ManageAccountDialog.tsx');
  const account = { id: 'manager-id', username: 'manager-test', fullName: 'Manager', status: 'ACTIVE', roles: ['ROLE_BRANCH_MANAGER'], branchIds: [] };
  const html = renderToStaticMarkup(React.createElement(ManageAccountDialog, { account, branches: [], onClose() {}, async onUpdated() {} }));
  const usernameInput = html.match(/<input[^>]*name="username"[^>]*>/)?.[0] ?? '';
  assert.match(usernameInput, /autoComplete="username"/);
  assert.match(usernameInput, /value="manager-test"/);
  assert.match(usernameInput, /readOnly/);
  assert.match(usernameInput, /tabindex="-1"/i);
  assert.match(html, /<strong class="text-sm">manager-test<\/strong>/);
  assert.match(html, /type="password"[^>]*autoComplete="new-password"/);
});
