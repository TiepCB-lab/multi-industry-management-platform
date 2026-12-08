const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

test('admin routes wait for verified server profile and isolate business roles', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const [auth, route, query, router] = await Promise.all([
      server.ssrLoadModule('/src/modules/auth/AuthContext.tsx'),
      server.ssrLoadModule('/src/app/RoleRoute.tsx'),
      import('@tanstack/react-query'), import('react-router-dom'),
    ]);
    const session = { accessToken: 'test', expiresAt: Date.now() + 60000, username: 'admin', fullName: 'Admin', tenantId: 'tenant', branchIds: [], activeBranchId: null };
    global.localStorage = { getItem: () => JSON.stringify(session) };
    const client = new query.QueryClient({ defaultOptions: { queries: { retry: false } } });
    const render = (admin) => renderToStaticMarkup(React.createElement(query.QueryClientProvider, { client }, React.createElement(auth.AuthProvider, null,
      React.createElement(router.MemoryRouter, { initialEntries: ['/'] }, React.createElement(router.Routes, null,
        React.createElement(router.Route, { element: React.createElement(route.RoleRoute, { admin }) }, React.createElement(router.Route, { path: '/', element: React.createElement('p', null, 'PROTECTED_CONTENT') })))))));
    assert.match(render(true), /Đang kiểm tra quyền/);
    client.setQueryData(['verified-route-profile', 'test'], { roles: ['ROLE_BUSINESS_OWNER'] });
    assert.doesNotMatch(render(true), /PROTECTED_CONTENT/);
    assert.match(render(false), /PROTECTED_CONTENT/);
    client.setQueryData(['verified-route-profile', 'test'], { roles: ['ROLE_SYSTEM_ADMIN'] });
    assert.match(render(true), /PROTECTED_CONTENT/);
    assert.doesNotMatch(render(false), /PROTECTED_CONTENT/);
    client.setQueryData(['verified-route-profile', 'test'], { roles: ['SYSTEM_ADMIN'] });
    assert.match(render(true), /PROTECTED_CONTENT/);
    client.setQueryData(['verified-route-profile', 'test'], { roles: ['ROLE_BUSINESS_OWNER'], mustChangePassword: true });
    const forcedHtml = render(false);
    assert.match(forcedHtml, /Bắt buộc đổi mật khẩu/);
    assert.doesNotMatch(forcedHtml, /PROTECTED_CONTENT/);
  } finally {
    delete global.localStorage;
    await server.close();
  }
});
