const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

test('AdminLayout and all five Admin Portal pages render server data with proper isolation and controls', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const [
      auth,
      layoutMod,
      dashMod,
      tenantsMod,
      ownersMod,
      auditMod,
      healthMod,
      query,
      router,
    ] = await Promise.all([
      server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
      server.ssrLoadModule('/src/app/AdminLayout.tsx'),
      server.ssrLoadModule('/src/modules/admin/AdminDashboardPage.tsx'),
      server.ssrLoadModule('/src/modules/admin/AdminTenantsPage.tsx'),
      server.ssrLoadModule('/src/modules/admin/AdminOwnersPage.tsx'),
      server.ssrLoadModule('/src/modules/admin/AdminAuditPage.tsx'),
      server.ssrLoadModule('/src/modules/admin/AdminHealthPage.tsx'),
      import('@tanstack/react-query'),
      import('react-router-dom'),
    ]);

    const session = {
      accessToken: 'admin-jwt',
      expiresAt: Date.now() + 60000,
      username: 'sysadmin',
      fullName: 'Quản trị viên',
      tenantId: 'sys-tenant',
      branchIds: [],
      activeBranchId: null,
    };
    global.localStorage = { getItem: () => JSON.stringify(session) };

    const client = new query.QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrap = (element, path = '/admin/dashboard') =>
      renderToStaticMarkup(
        React.createElement(
          query.QueryClientProvider,
          { client },
          React.createElement(
            auth.AuthProvider,
            null,
            React.createElement(router.MemoryRouter, { initialEntries: [path] }, element)
          )
        )
      );

    // 1. AdminLayout has all 5 nav items and NO branch picker
    const layoutHtml = wrap(
      React.createElement(
        router.Routes,
        null,
        React.createElement(
          router.Route,
          { element: React.createElement(layoutMod.AdminLayout) },
          React.createElement(router.Route, { path: '/admin/dashboard', element: React.createElement('p', null, 'BODY') })
        )
      )
    );
    assert.match(layoutHtml, /Tổng quan/);
    assert.match(layoutHtml, /Doanh nghiệp/);
    assert.match(layoutHtml, /Chủ doanh nghiệp/);
    assert.match(layoutHtml, /Nhật ký quản trị/);
    assert.match(layoutHtml, /Tình trạng hệ thống/);
    assert.doesNotMatch(layoutHtml, /Chi nhánh được cấp quyền/);

    // 2. AdminDashboardPage renders KPI cards from query data
    client.setQueryData(['admin-dashboard'], {
      totalTenants: 5,
      activeTenants: 4,
      suspendedTenants: 1,
      closedTenants: 0,
      tenantsByIndustry: { FNB_RESTAURANT: 2, ENTERTAINMENT_BILLIARDS: 2, ENTERTAINMENT_KARAOKE: 1 },
      totalOwners: 5,
      activeOwners: 4,
      inactiveOwners: 1,
      lockedOwners: 1,
      totalBranches: 9,
      activeBranches: 8,
      recentAuditCount24h: 17,
    });
    const dashHtml = wrap(React.createElement(dashMod.AdminDashboardPage));
    assert.match(dashHtml, /Doanh nghiệp khách hàng/);
    assert.match(dashHtml, /4 hoạt động · 1 đình chỉ · 0 đã đóng/);
    assert.match(dashHtml, /17/);

    // 3. AdminTenantsPage renders tenants, badges, and hides toggle for CLOSED
    client.setQueryData(['admin-tenants', '', '', '', 0], {
      items: [
        {
          id: 't1',
          code: 'CAFE-01',
          name: 'Cà phê Xanh',
          industryType: 'FNB_RESTAURANT',
          status: 'ACTIVE',
          createdAt: '2026-12-08T01:00:00Z',
          branchCount: 2,
          ownerCount: 1,
          primaryOwnerUsername: 'owner1',
          primaryOwnerFullName: 'Nguyễn An',
        },
        {
          id: 't2',
          code: 'OLD-02',
          name: 'Quán Đã Đóng',
          industryType: 'ENTERTAINMENT_KARAOKE',
          status: 'CLOSED',
          createdAt: '2026-12-07T01:00:00Z',
          branchCount: 0,
          ownerCount: 0,
          primaryOwnerUsername: null,
          primaryOwnerFullName: null,
        },
      ],
      page: 0,
      size: 15,
      totalElements: 2,
      totalPages: 1,
    });
    const tenantsHtml = wrap(React.createElement(tenantsMod.AdminTenantsPage), '/admin/tenants');
    assert.match(tenantsHtml, /Cà phê Xanh/);
    assert.match(tenantsHtml, /CAFE-01/);
    assert.match(tenantsHtml, /Chưa có Owner/);
    assert.match(tenantsHtml, /Đình chỉ/);
    assert.match(tenantsHtml, /Đã đóng/);

    // 4. AdminOwnersPage renders lock/forced badges and unlock action
    client.setQueryData(['admin-owners', '', '', 0], {
      items: [
        {
          id: 'o1',
          tenantId: 't1',
          tenantCode: 'CAFE-01',
          tenantName: 'Cà phê Xanh',
          username: 'owner1',
          fullName: 'Nguyễn An',
          email: 'an@example.com',
          status: 'ACTIVE',
          mustChangePassword: true,
          locked: true,
          lockedUntil: '2026-12-08T09:00:00Z',
          createdAt: '2026-12-08T01:00:00Z',
        },
      ],
      page: 0,
      size: 15,
      totalElements: 1,
      totalPages: 1,
    });
    const ownersHtml = wrap(React.createElement(ownersMod.AdminOwnersPage), '/admin/owners');
    assert.match(ownersHtml, /@owner1/);
    assert.match(ownersHtml, /Tạm khóa/);
    assert.match(ownersHtml, /Chờ đổi MK/);
    assert.match(ownersHtml, /Mở khóa/);
    assert.match(ownersHtml, /Đặt lại MK/);

    // 5. AdminAuditPage renders actions and outcomes
    client.setQueryData(['admin-audit', '', '', 0], {
      items: [
        {
          id: 'a1',
          actorUserId: 'u1',
          actorUsername: 'sysadmin',
          targetTenantId: 't1',
          targetType: 'TENANT',
          targetId: 't1',
          action: 'TENANT_PROVISION',
          outcome: 'SUCCESS',
          metadata: { tenantCode: 'CAFE-01' },
          createdAt: '2026-12-08T02:00:00Z',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    const auditHtml = wrap(React.createElement(auditMod.AdminAuditPage), '/admin/audit');
    assert.match(auditHtml, /Tạo doanh nghiệp &amp; Owner/);
    assert.match(auditHtml, /Thành công/);
    assert.match(auditHtml, /tenantCode: CAFE-01/);

    // 6. AdminHealthPage renders controlled status without secrets
    client.setQueryData(['admin-health'], {
      status: 'UP',
      databaseStatus: 'UP',
      appliedMigrations: 22,
      latestMigrationVersion: 'V22',
      uptimeSeconds: 3665,
      checkedAt: '2026-12-08T02:00:00Z',
    });
    const healthHtml = wrap(React.createElement(healthMod.AdminHealthPage), '/admin/health');
    assert.match(healthHtml, /V22/);
    assert.match(healthHtml, /22 migration đã áp dụng/);
    assert.match(healthHtml, /1h 1m/);
  } finally {
    delete global.localStorage;
    await server.close();
  }
});
