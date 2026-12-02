const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let server;
after(async () => { if (server) await server.close(); delete global.localStorage; });

test('workspace uses the current tenant and granted branch names, never demo identity', async () => {
  const { createServer } = await import('vite');
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const [auth, guard, layout, query, router] = await Promise.all([
    server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
    server.ssrLoadModule('/src/shared/store/navigationGuard.tsx'),
    server.ssrLoadModule('/src/app/WorkspaceLayout.tsx'),
    import('@tanstack/react-query'), import('react-router-dom'),
  ]);
  const session = { accessToken: 'test-token', expiresAt: Date.now() + 60000, username: 'owner', fullName: 'Test Owner', tenantId: 'tenant-a', branchIds: ['branch-a'], activeBranchId: 'branch-a' };
  global.localStorage = { getItem: key => key === 'mimp.auth.session.v1' ? JSON.stringify(session) : null };
  const client = new query.QueryClient();
  const renderWorkspace = () => renderToStaticMarkup(React.createElement(query.QueryClientProvider, { client },
    React.createElement(auth.AuthProvider, null,
      React.createElement(guard.NavigationGuardProvider, null, React.createElement(router.MemoryRouter, null,
        React.createElement(layout.WorkspaceLayout))))));
  const pending = renderWorkspace();
  assert.match(pending, /Đang tải doanh nghiệp/);
  assert.match(pending, /Đang tải chi nhánh/);
  assert.doesNotMatch(pending, /<strong>Không gian doanh nghiệp<\/strong>|Chi nhánh 1/);
  client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: ['ROLE_BUSINESS_OWNER'] });
  client.setQueryData(['tenant', 'tenant-a'], { name: 'Doanh nghiệp A' });
  client.setQueryData(['branches', 'tenant-a'], [{ id: 'branch-a', name: 'Chi nhánh A' }, { id: 'branch-b', name: 'Chi nhánh khác' }]);
  const html = renderWorkspace();
  assert.match(html, /Doanh nghiệp A/);
  assert.match(html, /Chi nhánh A/);
  assert.match(html, /href="\/team"/);
  assert.doesNotMatch(html, /Chi nhánh khác|Mộc &amp; Co\.|Chi nhánh dữ liệu mẫu/);
  for (const role of ['ROLE_BRANCH_MANAGER', 'ROLE_STAFF']) {
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: [role] });
    assert.doesNotMatch(renderWorkspace(), /href="\/team"/);
  }
});
