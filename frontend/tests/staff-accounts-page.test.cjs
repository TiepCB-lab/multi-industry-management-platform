const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let server;
after(async () => { if (server) await server.close(); delete global.localStorage; });

test('staff account screen displays server data only to an owner', async () => {
  const { createServer } = await import('vite');
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const [auth, page, query] = await Promise.all([
    server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
    server.ssrLoadModule('/src/modules/team/StaffAccountsPage.tsx'),
    import('@tanstack/react-query'),
  ]);
  const session = { accessToken: 'test', expiresAt: Date.now() + 60000, username: 'owner', fullName: 'Owner', tenantId: 'tenant-a', branchIds: ['branch-a'], activeBranchId: 'branch-a' };
  global.localStorage = { getItem: () => JSON.stringify(session) };
  const client = new query.QueryClient();
  const render = () => renderToStaticMarkup(React.createElement(query.QueryClientProvider, { client }, React.createElement(auth.AuthProvider, null, React.createElement(page.StaffAccountsPage))));
  client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_STAFF'] });
  assert.match(render(), /Không có quyền quản lý tài khoản/);
  client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_BUSINESS_OWNER'] });
  client.setQueryData(['branches', 'tenant-a'], [{ id: 'branch-a', name: 'Chi nhánh A', isActive: true }]);
  client.setQueryData(['staff-accounts', 'tenant-a'], [{ id: 'id-a', fullName: 'Nhân viên thật', username: 'staff-a', status: 'ACTIVE', roles: ['ROLE_STAFF'], branchIds: ['branch-a'] }]);
  const html = render();
  assert.match(html, /Nhân viên thật/);
  assert.match(html, /Chi nhánh A/);
  assert.match(html, /Tạo tài khoản/);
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
