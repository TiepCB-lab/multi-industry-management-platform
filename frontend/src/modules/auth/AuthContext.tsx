import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { endSession, readSession, selectBranch, SESSION_CHANGED, SESSION_KEY, startSession, type AuthSession } from './session';

const AuthContext = createContext<{ session: AuthSession | null; login: typeof startSession; logout: typeof endSession; selectBranch: typeof selectBranch } | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readSession);
  const queryClient = useQueryClient();
  const scope = `${session?.accessToken ?? ''}:${session?.activeBranchId ?? ''}`;
  const previousScope = useRef(scope);
  useEffect(() => {
    if (scope !== previousScope.current) { queryClient.clear(); previousScope.current = scope; }
  }, [queryClient, scope]);
  useEffect(() => {
    const sync = () => setSession(readSession());
    const onStorage = (event: StorageEvent) => { if (event.key === SESSION_KEY || event.key === null) sync(); };
    window.addEventListener(SESSION_CHANGED, sync);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(SESSION_CHANGED, sync); window.removeEventListener('storage', onStorage); };
  }, []);
  useEffect(() => {
    if (!session) return;
    let timer: number;
    const check = () => {
      const remaining = session.expiresAt - Date.now();
      if (remaining <= 0) { if (!readSession()) endSession(); return; }
      timer = window.setTimeout(check, Math.min(remaining, 2147483647));
    };
    check();
    return () => window.clearTimeout(timer);
  }, [session]);
  return <AuthContext.Provider value={{ session, login: startSession, logout: endSession, selectBranch }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is required');
  return value;
}
