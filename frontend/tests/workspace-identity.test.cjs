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
  client.setQueryData(['my-branches', 'tenant-a', 'owner', 'branch-a'], [{ id: 'branch-a', name: 'Chi nhánh A' }]);
  const html = renderWorkspace();
  assert.match(html, /Doanh nghiệp A/);
  assert.match(html, /Chi nhánh A/);
  assert.match(html, /Chủ doanh nghiệp/);
  assert.match(html, /href="\/team"/);
  assert.doesNotMatch(html, /Chi nhánh khác|Mộc &amp; Co\.|Chi nhánh dữ liệu mẫu/);
  client.setQueryData(['allowed-resource-type', 'tenant-a'], 'TABLE_FNB');
  assert.doesNotMatch(renderWorkspace(), /href="\/sessions"/);
  client.setQueryData(['allowed-resource-type', 'tenant-a'], 'ROOM_KARAOKE');
  assert.match(renderWorkspace(), /href="\/sessions"/);
  for (const role of ['ROLE_BRANCH_MANAGER', 'ROLE_CASHIER', 'ROLE_STAFF']) {
    client.setQueryData(['profile', 'tenant-a', 'owner'], { roles: [role] });
    const roleHtml = renderWorkspace();
    if (role === 'ROLE_BRANCH_MANAGER') {
      assert.match(roleHtml, /href="\/team"/);
      assert.match(roleHtml, /href="\/dashboard"/);
      assert.match(roleHtml, /href="\/reports"/);
    } else {
      assert.doesNotMatch(roleHtml, /href="\/team"/);
      assert.doesNotMatch(roleHtml, /href="\/dashboard"/);
      assert.doesNotMatch(roleHtml, /href="\/reports"/);
    }
    if (role === 'ROLE_CASHIER') {
      const navMatches = roleHtml.match(/class="nav-item /g) ?? [];
      assert.equal(navMatches.length, 4);
      assert.doesNotMatch(roleHtml, /QUẢN LÝ KINH DOANH/);
      assert.match(roleHtml, /href="\/resources"/);
      assert.match(roleHtml, /href="\/sessions"/);
      assert.match(roleHtml, /href="\/orders"/);
      assert.match(roleHtml, /href="\/catalog"/);
    }
    assert.doesNotMatch(roleHtml, /href="\/settings"/);
    assert.match(roleHtml, /Chi nhánh A/);
  }
});

test('quick guide adapts to industry and role, links steps directly, and removes outdated server note', async () => {
  const { createServer } = await import('vite');
  if (!server) server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  const layout = await server.ssrLoadModule('/src/app/WorkspaceLayout.tsx');

  const karaokeOwner = layout.buildQuickGuide(['ROLE_BUSINESS_OWNER'], 'ROOM_KARAOKE');
  assert.equal(karaokeOwner.ctaPath, '/resources');
  assert.match(karaokeOwner.ctaLabel, /phòng/i);
  assert.ok(karaokeOwner.steps.some(s => s.path === '/settings'));
  assert.ok(karaokeOwner.steps.some(s => s.path === '/sessions'));
  assert.ok(karaokeOwner.steps.some(s => s.path === '/reports'));

  const billiardsManager = layout.buildQuickGuide(['ROLE_BRANCH_MANAGER'], 'TABLE_BILLIARDS');
  assert.match(billiardsManager.ctaLabel, /bàn/i);
  assert.ok(billiardsManager.steps.some(s => s.path === '/catalog'));
  assert.ok(!billiardsManager.steps.some(s => s.path === '/settings'));

  const karaokeCashier = layout.buildQuickGuide(['ROLE_CASHIER'], 'ROOM_KARAOKE');
  assert.equal(karaokeCashier.ctaPath, '/sessions');
  assert.ok(!karaokeCashier.steps.some(s => s.path === '/settings' || s.path === '/reports'));

  const fnbStaff = layout.buildQuickGuide(['ROLE_STAFF'], 'TABLE_FNB');
  assert.equal(fnbStaff.ctaPath, '/orders');
  assert.ok(!fnbStaff.steps.some(s => s.path === '/sessions'));

  const helpHtml = renderToStaticMarkup(React.createElement(layout.WorkspaceOverlays, {
    overlay: 'help',
    query: '',
    navigation: [],
    roles: ['ROLE_BUSINESS_OWNER'],
    resourceType: 'ROOM_KARAOKE',
    onQueryChange: () => {},
    onClose: () => {},
    onNavigate: () => {},
  }));
  assert.match(helpHtml, /Mở quản lý phòng/);
  assert.match(helpHtml, /Ctrl \+ K/);
  assert.match(helpHtml, /help-step-button/);
  assert.doesNotMatch(helpHtml, /đang được kết nối với máy chủ/);
});
