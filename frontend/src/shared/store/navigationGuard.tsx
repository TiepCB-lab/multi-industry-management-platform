import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Button, Modal } from '@/shared/components/ui';

interface NavigationGuard {
  dirty: boolean;
  setDirty: (dirty: boolean) => void;
  request: (action: () => void) => void;
}
const GuardContext = createContext<NavigationGuard | null>(null);

export function NavigationGuardProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<{ action: () => void } | null>(null);
  const request = useCallback((action: () => void) => {
    if (dirty) setPending({ action }); else action();
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty]);

  return <GuardContext.Provider value={{ dirty, setDirty, request }}>{children}{pending && <Modal title="Rời bản nháp chưa lưu?" description="Các thay đổi bố trí mặt bằng chưa được lưu. Bạn có thể quay lại lưu sơ đồ trước khi chuyển màn hình hoặc chi nhánh." onClose={() => setPending(null)}><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPending(null)}>Ở lại chỉnh sửa</Button><Button variant="danger" onClick={() => { const action = pending.action; setPending(null); setDirty(false); action(); }}>Bỏ thay đổi & tiếp tục</Button></div></Modal>}</GuardContext.Provider>;
}

export function useNavigationGuard() {
  const guard = useContext(GuardContext);
  if (!guard) throw new Error('NavigationGuardProvider is required');
  return guard;
}
