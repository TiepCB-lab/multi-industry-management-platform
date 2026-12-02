import { useState, type SubmitEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { getBranches, getProfile } from '@/shared/api/managementApi';
import { apiClient } from '@/shared/api/apiClient';
import { Badge, Button, EmptyState, Modal, PageHeader } from '@/shared/components/ui';
import { ManageAccountDialog } from './ManageAccountDialog';

export type Account = { id: string; username: string; fullName: string; status: string; roles: string[]; branchIds: string[] };
type CreateAccount = { username: string; fullName: string; role: 'ROLE_BRANCH_MANAGER' | 'ROLE_STAFF'; branchIds: string[] };
const roleNames: Record<string, string> = { ROLE_BUSINESS_OWNER: 'Chủ doanh nghiệp', ROLE_BRANCH_MANAGER: 'Quản lý chi nhánh', ROLE_STAFF: 'Nhân viên', ROLE_CASHIER: 'Thu ngân' };

export function StaffAccountsPage() {
  const { session } = useAuth();
  const client = useQueryClient();
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const isOwner = profile.data?.roles.includes('ROLE_BUSINESS_OWNER') ?? false;
  const accounts = useQuery({ queryKey: ['staff-accounts', session?.tenantId], queryFn: async () => (await apiClient.get<Account[]>('/staff-accounts')).data, enabled: isOwner });
  const branches = useQuery({ queryKey: ['branches', session?.tenantId], queryFn: getBranches, enabled: isOwner });
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState<Account | null>(null);
  const [form, setForm] = useState<CreateAccount>({ username: '', fullName: '', role: 'ROLE_STAFF', branchIds: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (!busy) { setOpen(false); setForm({ username: '', fullName: '', role: 'ROLE_STAFF', branchIds: [] }); setError(''); } };
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const password = String(new FormData(event.currentTarget).get('password') ?? '');
    setBusy(true); setError('');
    try { await apiClient.post('/staff-accounts', { ...form, password }); setOpen(false); setForm({ username: '', fullName: '', role: 'ROLE_STAFF', branchIds: [] }); void client.invalidateQueries({ queryKey: ['staff-accounts', session?.tenantId] }); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thể tạo tài khoản.'); }
    finally { setBusy(false); }
  };

  if (profile.isPending) return <p>Đang kiểm tra quyền truy cập…</p>;
  if (profile.isError) return <div role="alert">Không kiểm tra được quyền truy cập. <Button variant="secondary" onClick={() => void profile.refetch()}>Thử lại</Button></div>;
  if (!isOwner) return <EmptyState title="Không có quyền quản lý tài khoản" description="Chỉ chủ doanh nghiệp được tạo và xem danh sách tài khoản." />;
  return <div className="stack">
    <PageHeader title="Tài khoản nhân viên" description="Tạo tài khoản đăng nhập và cấp chi nhánh làm việc." actions={<Button disabled={!branches.data} onClick={() => setOpen(true)}><Plus size={17} /> Tạo tài khoản</Button>} />
    {branches.isError && <div role="alert">Không tải được chi nhánh. <Button variant="secondary" onClick={() => void branches.refetch()}>Thử lại</Button></div>}
    <section className="panel">
      {accounts.isPending && <p className="p-5">Đang tải tài khoản…</p>}
      {accounts.isError && <div role="alert" className="p-5">Không tải được danh sách tài khoản. <Button variant="secondary" onClick={() => void accounts.refetch()}>Thử lại</Button></div>}
      {accounts.isSuccess && (accounts.data.length === 0 ? <EmptyState title="Chưa có tài khoản" /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Họ tên</th><th>Tên đăng nhập</th><th>Vai trò</th><th>Chi nhánh</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{accounts.data.map(account => <tr key={account.id}><td>{account.fullName}</td><td>{account.username}</td><td>{account.roles.map(role => roleNames[role] ?? role).join(', ')}</td><td>{account.branchIds.map(id => branches.data?.find(branch => branch.id === id)?.name ?? `Chi nhánh (${id.slice(0, 8)})`).join(', ') || 'Chưa được cấp'}</td><td><Badge tone={account.status === 'ACTIVE' ? 'green' : 'neutral'}>{account.status === 'ACTIVE' ? 'Đang hoạt động' : 'Ngừng hoạt động'}</Badge></td><td>{account.roles.length === 1 && ['ROLE_STAFF', 'ROLE_BRANCH_MANAGER'].includes(account.roles[0]) && <Button variant="secondary" size="sm" disabled={!branches.data} onClick={() => setManaging(account)}>Quản lý</Button>}</td></tr>)}</tbody></table></div>)}
    </section>
    {open && <Modal title="Tạo tài khoản nhân viên" description="Chọn vai trò và ít nhất một chi nhánh đang hoạt động." onClose={close}><form className="stack" onSubmit={event => void submit(event)}>
      <label className="field"><span className="label">Họ và tên *</span><input className="input" required maxLength={255} value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} /></label>
      <label className="field"><span className="label">Tên đăng nhập *</span><input className="input" required minLength={3} maxLength={100} pattern="[A-Za-z0-9._-]+" autoComplete="off" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} /><span className="muted text-xs">Dùng chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.</span></label>
      <label className="field"><span className="label">Mật khẩu ban đầu *</span><input className="input" type="password" name="password" required minLength={8} autoComplete="new-password" /><span className="muted text-xs">Ít nhất 8 ký tự. Trao mật khẩu trực tiếp cho nhân viên qua kênh an toàn.</span></label>
      <label className="field"><span className="label">Vai trò *</span><select className="select" value={form.role} onChange={e => setForm({ ...form, role: e.target.value as CreateAccount['role'] })}><option value="ROLE_STAFF">Nhân viên</option><option value="ROLE_BRANCH_MANAGER">Quản lý chi nhánh</option></select></label>
      <fieldset className="field"><legend className="label">Chi nhánh làm việc *</legend>{branches.data?.filter(branch => branch.isActive).map(branch => <label key={branch.id}><input type="checkbox" checked={form.branchIds.includes(branch.id)} onChange={e => setForm({ ...form, branchIds: e.target.checked ? [...form.branchIds, branch.id] : form.branchIds.filter(id => id !== branch.id) })} /> {branch.name}</label>)}{!branches.data?.some(branch => branch.isActive) && <p>Không có chi nhánh đang hoạt động.</p>}</fieldset>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={close}>Hủy</Button><Button type="submit" disabled={busy || !form.branchIds.length}>{busy ? 'Đang tạo…' : 'Tạo tài khoản'}</Button></div>
    </form></Modal>}
    {managing && <ManageAccountDialog account={managing} branches={branches.data ?? []} onClose={() => setManaging(null)} onUpdated={async () => { await client.invalidateQueries({ queryKey: ['staff-accounts', session?.tenantId] }); }} />}
  </div>;
}
