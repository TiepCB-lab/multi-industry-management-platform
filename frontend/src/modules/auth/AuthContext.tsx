import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, X } from 'lucide-react';
import { endSession, readSession, restoreProfile, selectBranch, SESSION_CHANGED, SESSION_KEY, startSession, type AuthSession } from './session';
import { getCurrentUser, logoutCurrentToken, type CurrentUser } from './authApi';

const AuthContext = createContext<{ session: AuthSession | null; restoring: boolean; branchNotice: boolean; reconcileProfile: (profile: CurrentUser, token: string) => void; login: typeof startSession; logout: () => Promise<void>; selectBranch: typeof selectBranch } | null>(null);

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const initialSession = useRef(readSession());
  const [session, setSession] = useState<AuthSession | null>(initialSession.current);
  const [restoring, setRestoring] = useState(!!initialSession.current);
  const [branchNotice, setBranchNotice] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const reconcileProfile = (profile: CurrentUser, token: string) => {
    if (restoreProfile(profile, token)) setBranchNotice(true);
  };
  const queryClient = useQueryClient();
  const previousScope = useRef(`${session?.accessToken ?? ''}:${session?.activeBranchId ?? ''}`);
  const previousToken = useRef(session?.accessToken);
  useEffect(() => {
    const sync = () => {
      const nextSession = readSession();
      if (nextSession?.accessToken !== previousToken.current) {
        previousToken.current = nextSession?.accessToken;
        setBranchNotice(false);
      }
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
      if (active) reconcileProfile(profile, token);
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
    setLogoutError('');
    const token = readSession()?.accessToken;
    if (!token) { endSession(); return; }
    try { await logoutCurrentToken(); }
    catch { setLogoutError('Không thể đăng xuất. Vui lòng kiểm tra kết nối và thử lại.'); return; }
    if (readSession()?.accessToken === token) endSession();
  };
  const value = useMemo(() => ({ session, restoring, branchNotice, reconcileProfile, login: startSession, logout, selectBranch }), [session, restoring, branchNotice]);
  return (
    <AuthContext.Provider value={value}>
      {children}
      {logoutError && (
        <div className="toast toast-error" role="alert">
          <span><AlertCircle size={17} aria-hidden="true" /></span>
          <span>{logoutError}</span>
          <button type="button" className="icon-button" aria-label="Đóng thông báo" onClick={() => setLogoutError('')}><X size={15} /></button>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is required');
  return value;
}
