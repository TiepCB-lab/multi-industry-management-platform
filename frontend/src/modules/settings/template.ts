import type { ConfigurationData, FsmRule } from '../../shared/api/managementApi';

export type Template = 'FNB' | 'BILLIARDS' | 'KARAOKE';
export type TemplateChoice = Template | 'CUSTOM';

const codes: Record<Template, string> = { FNB: 'TABLE_FNB', BILLIARDS: 'TABLE_BILLIARDS', KARAOKE: 'ROOM_KARAOKE' };
const sessionEvents = new Set(['END_SESSION', 'CANCEL_SESSION']);

export function parseConfiguration(schema: string): ConfigurationData {
  const data: unknown = JSON.parse(schema);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Cấu hình không hợp lệ');
  const candidate = data as ConfigurationData;
  if (!candidate.enabledModules || typeof candidate.enabledModules !== 'object' || Array.isArray(candidate.enabledModules)
      || typeof candidate.enabledModules.moduleSessions !== 'boolean' || !Array.isArray(candidate.resourceTypes)
      || !candidate.resourceTypes.every(item => item && typeof item.code === 'string' && typeof item.supportsSession === 'boolean')
      || !Array.isArray(candidate.fsmRules) || !candidate.fsmRules.every(rule => rule && typeof rule.event === 'string'
        && typeof rule.from === 'string' && typeof rule.to === 'string')) throw new Error('Cấu hình không hợp lệ');
  return candidate;
}

export function currentTemplate(current?: ConfigurationData): TemplateChoice {
  if (!current) return 'FNB';
  if (current.resourceTypes.length !== 1) return 'CUSTOM';
  const resource = current.resourceTypes[0];
  if (resource.code === codes.FNB && !resource.supportsSession && !current.enabledModules.moduleSessions) return 'FNB';
  if (resource.code === codes.BILLIARDS && resource.supportsSession && current.enabledModules.moduleSessions) return 'BILLIARDS';
  if (resource.code === codes.KARAOKE && resource.supportsSession && current.enabledModules.moduleSessions) return 'KARAOKE';
  return 'CUSTOM';
}

export function buildTemplate(template: Template, policyId: string, current?: ConfigurationData): ConfigurationData {
  const sessions = template !== 'FNB';
  const retained = (current?.fsmRules ?? []).filter(rule => !sessionEvents.has(rule.event));
  const orderRules = retained.filter(rule => ['MODIFY_ITEMS', 'CHECKOUT_REQUEST', 'PAYMENT_SUCCESS', 'CANCEL_ORDER'].includes(rule.event));
  const canCancel = orderRules.length === 0 || orderRules.some(rule => rule.event === 'CANCEL_ORDER');
  const sessionRules: FsmRule[] = sessions ? [{ from: 'ACTIVE', event: 'END_SESSION', to: 'COMPLETED' }] : [];
  if (sessions && canCancel && (!current?.enabledModules.moduleSessions || current.fsmRules.some(rule => rule.event === 'CANCEL_SESSION'))) {
    sessionRules.push({ from: 'ACTIVE', event: 'CANCEL_SESSION', to: 'CANCELLED' });
  }
  const previous = current?.resourceTypes.find(resource => resource.code === codes[template]);
  const resource = { ...previous, code: codes[template], supportsSession: sessions };
  if (sessions) resource.defaultPricingPolicyId = policyId;
  else delete resource.defaultPricingPolicyId;
  return { ...current, enabledModules: { ...current?.enabledModules, moduleSessions: sessions },
    resourceTypes: [resource], fsmRules: [...retained, ...sessionRules] };
}

export function hasTemplateChanges(template: TemplateChoice, policyId: string, current?: ConfigurationData): boolean {
  if (template === 'CUSTOM') return false;
  if (!current || currentTemplate(current) !== template) return true;
  return template !== 'FNB' && current.resourceTypes[0].defaultPricingPolicyId !== policyId;
}
