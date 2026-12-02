const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
async function stripTypes(file) {
  const { transformWithOxc } = await import('vite');
  return (await transformWithOxc(fs.readFileSync(file, 'utf8'), file)).code;
}

async function loadSession() {
  const data = new Map();
  const localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const events = [];
  const window = { dispatchEvent: event => events.push(event.type) };
  const code = (await stripTypes('src/modules/auth/session.ts'))
    .replace(/^import .*;\s*$/gm, '').replace(/export /g, '') +
    '\nmodule.exports = { SESSION_KEY, SESSION_CHANGED, readSession, startSession, selectBranch, restoreProfile, endSession };';
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require, localStorage, window, Event, Date, Number, Array, JSON });
  return { ...module.exports, localStorage, events };
}

test('session accepts only granted branches, expires, and can be cleared', async () => {
  const auth = await loadSession();
  auth.startSession({ accessToken: 'test-token', expiresIn: 60, username: 'u', fullName: 'User', tenantId: 'tenant', branchIds: ['a', 'b'] });
  assert.equal(auth.readSession().activeBranchId, 'a');
  auth.selectBranch('other');
  assert.equal(auth.readSession().activeBranchId, 'a');
  auth.selectBranch('b');
  assert.equal(auth.readSession().activeBranchId, 'b');
  const stored = JSON.parse(auth.localStorage.getItem(auth.SESSION_KEY));
  stored.activeBranchId = 'other';
  auth.localStorage.setItem(auth.SESSION_KEY, JSON.stringify(stored));
  assert.equal(auth.readSession(), null);
  stored.activeBranchId = 'a';
  stored.expiresAt = Date.now() - 1;
  auth.localStorage.setItem(auth.SESSION_KEY, JSON.stringify(stored));
  assert.equal(auth.readSession(), null);
  auth.endSession();
  assert.equal(auth.localStorage.getItem(auth.SESSION_KEY), null);
  assert.equal(auth.events.length, 3);
});

test('invalid login response does not create a session', async () => {
  const auth = await loadSession();
  assert.throws(() => auth.startSession({ accessToken: '', expiresIn: 0, branchIds: [] }));
  assert.equal(auth.readSession(), null);
});

test('restoring uses current server branches and ignores stale profile responses', async () => {
  const auth = await loadSession();
  auth.startSession({ accessToken: 'first', expiresIn: 60, username: 'u', fullName: 'User', tenantId: 'tenant', branchIds: ['a', 'b'] });
  auth.selectBranch('b');
  assert.equal(auth.restoreProfile({ status: 'ACTIVE', username: 'u', fullName: 'Updated', tenantId: 'tenant', branchIds: ['a'] }, 'first'), true);
  assert.equal(auth.readSession().activeBranchId, 'a');
  assert.equal(auth.readSession().fullName, 'Updated');
  assert.equal(auth.restoreProfile({ status: 'ACTIVE', username: 'u', fullName: 'Updated', tenantId: 'tenant', branchIds: [] }, 'first'), true);
  assert.equal(auth.readSession().activeBranchId, null);
  auth.startSession({ accessToken: 'second', expiresIn: 60, username: 'other', fullName: 'Other', tenantId: 'other', branchIds: [] });
  assert.equal(auth.restoreProfile({ status: 'ACTIVE', username: 'u', fullName: 'Stale', tenantId: 'tenant', branchIds: ['a'] }, 'first'), false);
  assert.equal(auth.readSession().username, 'other');
});

test('API attaches the selected branch and clears only the matching session on 401', async () => {
  let requestHandler;
  let errorHandler;
  let session = { accessToken: 'current', activeBranchId: 'branch-a' };
  let cleared = 0;
  const client = { interceptors: {
    request: { use: fn => { requestHandler = fn; } },
    response: { use: (_ok, fail) => { errorHandler = fail; } },
  } };
  const code = (await stripTypes('src/shared/api/apiClient.ts'))
    .replace(/^import .*;\s*$/gm, '').replace(/export /g, '').replace('import.meta.env.VITE_API_BASE_URL', 'undefined');
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, axios: { create: () => client }, readSession: () => session, endSession: () => { cleared++; session = null; }, Promise, Error });
  const config = requestHandler({ url: '/orders', headers: {} });
  assert.equal(config.headers.Authorization, 'Bearer current');
  assert.equal(config.headers['X-Branch-Id'], 'branch-a');
  for (const url of ['/auth/me', '/auth/logout']) {
    const recovery = requestHandler({ url, headers: {} });
    assert.equal(recovery.headers.Authorization, 'Bearer current');
    assert.equal(recovery.headers['X-Branch-Id'], undefined);
  }
  const loginConfig = requestHandler({ url: '/auth/login', headers: {} });
  assert.equal(loginConfig.headers.Authorization, undefined);
  await assert.rejects(errorHandler({ response: { status: 401, data: {} }, config: { headers: { Authorization: 'Bearer old' } }, message: 'unauthorized' }));
  assert.equal(cleared, 0);
  await assert.rejects(errorHandler({ response: { status: 401, data: {} }, config, message: 'unauthorized' }));
  assert.equal(cleared, 1);
});
