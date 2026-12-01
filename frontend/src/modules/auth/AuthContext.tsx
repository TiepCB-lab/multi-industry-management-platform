import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { endSession, readSession, restoreProfile, selectBranch, SESSION_CHANGED, SESSION_KEY, startSession, type AuthSession } from './session';
import { getCurrentUser, logoutCurrentToken } from './authApi';

const AuthContext = createContext<{ session: AuthSession | null; restoring: boolean; login: typeof startSession; logout: () => Promise<void>; selectBranch: typeof selectBranch } | null>(null);

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const initialSession = useRef(readSession());
  const [session, setSession] = useState<AuthSession | null>(initialSession.current);
  const [restoring, setRestoring] = useState(!!initialSession.current);
  const queryClient = useQueryClient();
  const previousScope = useRef(`${session?.accessToken ?? ''}:${session?.activeBranchId ?? ''}`);
  useEffect(() => {
    const sync = () => {
      const nextSession = readSession();
      const nextScope = `${nextSession?.accessToken ?? ''}:${nextSession?.activeBranchId ?? ''}`;
      if (nextScope !== previousScope.current) {
        queryClient.clear();
        previousScope.current = nextScope;
      }
      setSession(nextSession);
    };
    const onStorage = (event: StorageEvent) => { if (event.key === SESSION_KEY || event.key === null) sync(); };
    window.addEventListener(SESSION_CHANGED, sync);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(SESSION_CHANGED, sync); window.removeEventListener('storage', onStorage); };
  }, [queryClient]);
  useEffect(() => {
    const token = initialSession.current?.accessToken;
    if (!token) return;
    let active = true;
    getCurrentUser().then(profile => {
      if (active) restoreProfile(profile, token);
    }).catch(() => {
      if (active && readSession()?.accessToken === token) endSession();
    }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!session) return;
    let timer: number;
    const check = () => {
      const remaining = session.expiresAt - Date.now();
      if (remaining <= 0) {
        if (!readSession()) endSession();
        return;
      }
      timer = window.setTimeout(check, Math.min(remaining, 2147483647));
    };
    check();
    return () => window.clearTimeout(timer);
  }, [session]);
  const logout = async () => {
    const token = readSession()?.accessToken;
    if (!token) { endSession(); return; }
    try { await logoutCurrentToken(); }
    catch { window.alert('Không thể đăng xuất. Vui lòng kiểm tra kết nối và thử lại.'); return; }
    if (readSession()?.accessToken === token) endSession();
  };
  const value = useMemo(() => ({ session, restoring, login: startSession, logout, selectBranch }), [session, restoring]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is required');
  return value;
}
