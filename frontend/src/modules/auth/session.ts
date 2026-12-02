import type { CurrentUser, LoginResponse } from './authApi';

export const SESSION_KEY = 'mimp.auth.session.v1';
export const SESSION_CHANGED = 'mimp-auth-changed';

export interface AuthSession {
  accessToken: string;
  expiresAt: number;
  username: string;
  fullName: string;
  tenantId: string;
  branchIds: string[];
  activeBranchId: string | null;
}

export function readSession(): AuthSession | null {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as AuthSession | null;
    if (!session || typeof session.accessToken !== 'string' || !session.accessToken ||
        typeof session.expiresAt !== 'number' || !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now() ||
        typeof session.username !== 'string' || typeof session.fullName !== 'string' || typeof session.tenantId !== 'string' ||
        !Array.isArray(session.branchIds) || !session.branchIds.every(id => typeof id === 'string') ||
        (session.activeBranchId !== null && !session.branchIds.includes(session.activeBranchId))) return null;
    return session;
  } catch { return null; }
}

function writeSession(session: AuthSession | null) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new Event(SESSION_CHANGED));
}

export function startSession(result: LoginResponse) {
  if (!result.accessToken || !Number.isFinite(result.expiresIn) || result.expiresIn <= 0 ||
      typeof result.username !== 'string' || typeof result.fullName !== 'string' || typeof result.tenantId !== 'string' ||
      !Array.isArray(result.branchIds) || !result.branchIds.every(id => typeof id === 'string')) {
    throw new Error('Phản hồi đăng nhập không hợp lệ.');
  }
  writeSession({ accessToken: result.accessToken, expiresAt: Date.now() + result.expiresIn * 1000,
    username: result.username, fullName: result.fullName, tenantId: result.tenantId,
    branchIds: result.branchIds, activeBranchId: result.branchIds[0] ?? null });
}

export function selectBranch(id: string) {
  const session = readSession();
  if (!session || !session.branchIds.includes(id)) return;
  writeSession({ ...session, activeBranchId: id });
}

export function restoreProfile(profile: CurrentUser, expectedToken: string) {
  const session = readSession();
  if (!session || session.accessToken !== expectedToken) return false;
  if (profile.status !== 'ACTIVE' || typeof profile.username !== 'string' || typeof profile.fullName !== 'string' ||
      typeof profile.tenantId !== 'string' || !Array.isArray(profile.branchIds) ||
      !profile.branchIds.every(id => typeof id === 'string')) throw new Error('Hồ sơ phiên không hợp lệ.');
  const activeBranchId = session.activeBranchId && profile.branchIds.includes(session.activeBranchId)
    ? session.activeBranchId : profile.branchIds[0] ?? null;
  writeSession({ ...session, username: profile.username, fullName: profile.fullName, tenantId: profile.tenantId,
    branchIds: profile.branchIds, activeBranchId });
  return session.activeBranchId !== null && session.activeBranchId !== activeBranchId;
}

export function endSession() { writeSession(null); }
