import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTemplate, currentTemplate, hasTemplateChanges, parseConfiguration } from '../src/modules/settings/template.ts';

const end = { from: 'ACTIVE', event: 'END_SESSION', to: 'COMPLETED' };
const cancel = { from: 'ACTIVE', event: 'CANCEL_SESSION', to: 'CANCELLED' };
const fnb = { enabledModules: { moduleSessions: false, moduleOrders: true },
  resourceTypes: [{ code: 'TABLE_FNB', supportsSession: false, name: 'Bàn ăn' }], fsmRules: [] };

test('mixed resource configuration is not silently identified as one template', () => {
  const mixed = { ...fnb, enabledModules: { moduleSessions: true },
    resourceTypes: [...fnb.resourceTypes, { code: 'TABLE_BILLIARDS', supportsSession: true, defaultPricingPolicyId: 'p1' }], fsmRules: [end, cancel] };
  assert.equal(currentTemplate(mixed), 'CUSTOM');
  assert.equal(hasTemplateChanges('CUSTOM', '', mixed), false);
  assert.equal(hasTemplateChanges('FNB', '', mixed), true);
});

test('configuration retains resource details without assigning a default price', () => {
  const current = { ...fnb, enabledModules: { moduleSessions: true, moduleOrders: true },
    resourceTypes: [{ code: 'TABLE_BILLIARDS', supportsSession: true, defaultPricingPolicyId: 'p1', name: 'Bàn bi-a' }], fsmRules: [end, cancel] };
  assert.equal(hasTemplateChanges('BILLIARDS', 'p1', current), false);
  const updated = buildTemplate('BILLIARDS', 'p2', current);
  assert.equal(updated.resourceTypes[0].name, 'Bàn bi-a');
  assert.equal(updated.resourceTypes[0].defaultPricingPolicyId, undefined);
  assert.equal(current.resourceTypes[0].defaultPricingPolicyId, 'p1');
  assert.deepEqual(updated.fsmRules, [end, cancel]);
});

test('enabling sessions retains allowed cancellation and other module flags', () => {
  const updated = buildTemplate('KARAOKE', 'policy', fnb);
  assert.deepEqual(updated.fsmRules, [end, cancel]);
  assert.equal(updated.enabledModules.moduleOrders, true);
  assert.equal(updated.resourceTypes[0].code, 'ROOM_KARAOKE');
});

test('refuses malformed active configuration before editing', () => {
  assert.throws(() => parseConfiguration('{"enabledModules":{},"resourceTypes":[],"fsmRules":[]}'));
  assert.throws(() => parseConfiguration('{"enabledModules":{"moduleSessions":true},"resourceTypes":[null],"fsmRules":[]}'));
});
