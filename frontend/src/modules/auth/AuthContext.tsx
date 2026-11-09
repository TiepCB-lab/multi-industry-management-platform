import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { endSession, readSession, selectBranch, SESSION_CHANGED, SESSION_KEY, startSession, type AuthSession } from './session';

const AuthContext = createContext<{ session: AuthSession | null; login: typeof startSession; logout: typeof endSession; selectBranch: typeof selectBranch } | null>(null);

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [session, setSession] = useState(readSession);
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
  const value = useMemo(() => ({ session, login: startSession, logout: endSession, selectBranch }), [session]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is required');
  return value;
}
