import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/modules/auth/AuthContext';
import { getBranches, getProfile } from '@/shared/api/managementApi';
import { apiClient } from '@/shared/api/apiClient';
import { Button, EmptyState, Modal } from '@/shared/components/ui';
import { ManageAccountDialog } from './ManageAccountDialog';
import { EmployeeProfiles } from './EmployeeProfiles';

export type Account = { id: string; username: string; fullName: string; status: string; roles: string[]; branchIds: string[]; linkedProfile: boolean };
const roleNames: Record<string, string> = { ROLE_BUSINESS_OWNER: 'Chủ doanh nghiệp', ROLE_BRANCH_MANAGER: 'Quản lý chi nhánh', ROLE_STAFF: 'Nhân viên', ROLE_CASHIER: 'Thu ngân' };

export function StaffAccountsPage() {
  const { session } = useAuth();
  const client = useQueryClient();
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const isOwner = profile.data?.roles.includes('ROLE_BUSINESS_OWNER') ?? false;
  const canManage = isOwner || (profile.data?.roles.includes('ROLE_BRANCH_MANAGER') ?? false);
  const accounts = useQuery({ queryKey: ['staff-accounts', session?.tenantId, session?.username], queryFn: async () => (await apiClient.get<Account[]>('/staff-accounts')).data, enabled: canManage });
  const branches = useQuery({ queryKey: ['staff-branches', session?.tenantId, session?.username], queryFn: getBranches, enabled: canManage });
  const [allOpen, setAllOpen] = useState(false);
  const [managing, setManaging] = useState<Account | null>(null);
  const [accountError, setAccountError] = useState('');
  if (profile.isPending) return <p>Đang kiểm tra quyền truy cập…</p>;
  if (profile.isError) return <div role="alert">Không kiểm tra được quyền truy cập. <Button variant="secondary" onClick={() => void profile.refetch()}>Thử lại</Button></div>;
  if (!canManage || !session) return <EmptyState title="Không có quyền quản lý tài khoản" />;
  const showAccount = (id: string) => { const account = accounts.data?.find(item => item.id === id); if (account) { setAccountError(''); setManaging(account); } else setAccountError('Bạn không có quyền xem tài khoản này hoặc tài khoản không còn tồn tại.'); };
  return <div className="stack">
    {session.activeBranchId && <EmployeeProfiles key={`${session.tenantId}:${session.activeBranchId}`} tenantId={session.tenantId} branchId={session.activeBranchId} isOwner={isOwner} branches={branches.data ?? []} onShowAccount={showAccount} onShowAll={() => setAllOpen(true)} accountsReady={accounts.isSuccess && branches.isSuccess} />}
    {accountError && <p role="alert">{accountError}</p>}
    {(accounts.isError || branches.isError) && <p role="alert">Không tải được tài khoản hoặc chi nhánh. <Button variant="secondary" onClick={() => { void accounts.refetch(); void branches.refetch(); }}>Thử lại</Button></p>}
    {allOpen && <Modal title="Tất cả tài khoản hiện có" closeOnBackdrop={false} onClose={() => setAllOpen(false)}><div className="table-wrap"><table className="data-table"><thead><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Vai trò</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{accounts.data?.map(account => <tr key={account.id}><td>{account.fullName}</td><td>{account.username}</td><td>{account.roles.map(role => roleNames[role] ?? role).join(', ')}</td><td>{account.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng hoạt động'}</td><td>{account.roles.length === 1 && ['ROLE_STAFF', 'ROLE_CASHIER', 'ROLE_BRANCH_MANAGER'].includes(account.roles[0]) && <Button variant="secondary" size="sm" onClick={() => setManaging(account)}>Xem tài khoản</Button>}</td></tr>)}</tbody></table></div></Modal>}
    {managing && <ManageAccountDialog account={managing} branches={branches.data ?? []} isOwner={isOwner} onClose={() => setManaging(null)} onUpdated={async () => { await client.invalidateQueries({ queryKey: ['staff-accounts', session.tenantId] }); }} />}
  </div>;
}
