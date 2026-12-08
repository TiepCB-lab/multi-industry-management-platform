import { useState, type SubmitEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/shared/api/apiClient';
import { Button, Modal } from '@/shared/components/ui';
import type { Branch } from '@/shared/api/managementApi';

type Profile = { id: string; branchId: string; branchIds: string[]; fullName: string; phone: string | null; jobTitle: string; active: boolean; userId?: string | null };

export function EmployeeProfiles({ tenantId, branchId, isOwner, branches, onShowAccount, onShowAll, accountsReady }: Readonly<{ tenantId: string; branchId: string; isOwner: boolean; branches: Branch[]; onShowAccount: (id: string) => void; onShowAll: () => void; accountsReady: boolean }>) {
  const client = useQueryClient();
  const key = ['employee-profiles', tenantId, branchId];
  const query = useQuery({ queryKey: key, queryFn: async () => (await apiClient.get<Profile[]>('/employee-profiles', { params: { branchId } })).data });
  const [editing, setEditing] = useState<Profile | null>(null);
  const [accountFor, setAccountFor] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing || busy) return;
    setBusy(true); setError('');
    try {
      const body = { branchIds: editing.branchIds, fullName: editing.fullName, phone: editing.phone, jobTitle: editing.jobTitle, active: editing.active };
      if (editing.id) await apiClient.put(`/employee-profiles/${editing.id}`, body);
      else await apiClient.post('/employee-profiles', body);
      await Promise.all([client.invalidateQueries({ queryKey: ['employee-profiles', tenantId] }), client.invalidateQueries({ queryKey: ['staff-accounts', tenantId] })]); setEditing(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Không lưu được hồ sơ.'); }
    finally { setBusy(false); }
  }
  async function createAccount(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); if (!accountFor || busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      await apiClient.post(`/employee-profiles/${accountFor.id}/account`, { username: data.get('username'), password: data.get('password') });
      await Promise.all([client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ['staff-accounts', tenantId] })]);
      setAccountFor(null);
    } catch (err) { setError(err instanceof Error ? err.message : 'Không tạo được tài khoản.'); }
    finally { setBusy(false); }
  }
  return <section className="panel p-6 stack">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="panel-title">Hồ sơ nhân viên</h2><p className="muted">Nhân viên tại chi nhánh đang chọn.</p></div><div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={!accountsReady} onClick={onShowAll}>Xem toàn bộ tài khoản</Button><Button onClick={() => { setError(''); setEditing({ id: '', branchId, branchIds: [branchId], fullName: '', phone: '', jobTitle: '', active: true }); }}>+ Thêm nhân viên</Button></div></div>
    {query.isPending && <p>Đang tải hồ sơ…</p>}
    {query.isError && <p role="alert">Không tải được hồ sơ. <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button></p>}
    {query.isSuccess && (query.data.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Họ tên</th><th>Vị trí</th><th>Số điện thoại</th><th>Trạng thái</th><th>Tài khoản</th><th>Thao tác</th></tr></thead><tbody>{query.data.map(item => <tr key={item.id}><td>{item.fullName}</td><td>{item.jobTitle}</td><td>{item.phone || '—'}</td><td>{item.active ? 'Đang làm việc' : 'Ngừng làm việc'}</td><td>{item.userId ? <Button variant="secondary" size="sm" disabled={!accountsReady} onClick={() => onShowAccount(item.userId!)}>Xem tài khoản</Button> : 'Chưa có tài khoản'}</td><td>{(isOwner || item.jobTitle !== 'Quản lý chi nhánh') && <><Button variant="secondary" size="sm" onClick={() => { setError(''); setEditing(item); }}>Sửa</Button>{!item.userId && item.active && ['Thu ngân', 'Quản lý chi nhánh'].includes(item.jobTitle) && <Button variant="secondary" size="sm" onClick={() => { setError(''); setShowPassword(false); setAccountFor(item); }}>Tạo tài khoản</Button>}</>}</td></tr>)}</tbody></table></div> : <p>Chi nhánh chưa có hồ sơ nhân viên.</p>)}
    {editing && <Modal title={editing.id ? 'Sửa hồ sơ nhân viên' : 'Thêm hồ sơ nhân viên'} closeOnBackdrop={false} onClose={() => { if (!busy) setEditing(null); }}><form className="stack" onSubmit={event => void save(event)}>
      <label className="field"><span className="label">Họ tên *</span><input className="input" required maxLength={255} value={editing.fullName} onChange={e => setEditing({ ...editing, fullName: e.target.value })} /></label>
      <label className="field"><span className="label">Vị trí công việc *</span><select className="select" required disabled={!!editing.userId} value={editing.jobTitle} onChange={e => setEditing({ ...editing, jobTitle: e.target.value })}><option value="">Chọn vị trí</option><option value="Nhân viên">Nhân viên</option><option value="Thu ngân">Thu ngân</option>{(isOwner || editing.jobTitle === 'Quản lý chi nhánh') && <option value="Quản lý chi nhánh">Quản lý chi nhánh</option>}{editing.jobTitle && !['Nhân viên', 'Thu ngân', 'Quản lý chi nhánh'].includes(editing.jobTitle) && <option value={editing.jobTitle}>{editing.jobTitle} (trước đây)</option>}</select></label>
      <fieldset className="field"><legend className="label">Chi nhánh làm việc *</legend>{branches.filter(branch => branch.isActive || editing.branchIds.includes(branch.id)).map(branch => <label key={branch.id}><input type="checkbox" checked={editing.branchIds.includes(branch.id)} onChange={e => setEditing({ ...editing, branchIds: e.target.checked ? [...editing.branchIds, branch.id] : editing.branchIds.filter(id => id !== branch.id) })} /> {branch.name}{branch.isActive ? '' : ' (ngừng hoạt động)'}</label>)}</fieldset>
      <label className="field"><span className="label">Số điện thoại</span><input className="input" maxLength={30} value={editing.phone ?? ''} onChange={e => setEditing({ ...editing, phone: e.target.value })} /></label>
      <label><input type="checkbox" checked={editing.active} onChange={e => setEditing({ ...editing, active: e.target.checked })} /> Đang làm việc</label>
      {editing.userId && <p className="muted">Trạng thái hồ sơ không thay đổi quyền đăng nhập. Để ngắt truy cập, hãy ngừng tài khoản trong danh sách tài khoản làm việc.</p>}
      {error && <p role="alert">{error}</p>}<div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setEditing(null)}>Hủy</Button><Button type="submit" disabled={busy || !editing.branchIds.length}>Lưu hồ sơ</Button></div>
    </form></Modal>}
    {accountFor && <Modal title={`Tạo tài khoản cho ${accountFor.fullName}`} description={`Quyền ${accountFor.jobTitle} và chi nhánh được lấy từ hồ sơ.`} closeOnBackdrop={false} onClose={() => { if (!busy) setAccountFor(null); }}><form className="stack" onSubmit={event => void createAccount(event)}>
      <label className="field"><span className="label">Tên đăng nhập *</span><input className="input" name="username" required minLength={3} maxLength={100} pattern="[A-Za-z0-9._-]+" autoComplete="off" /></label>
      <label className="field"><span className="label">Mật khẩu ban đầu *</span><input className="input" type={showPassword ? 'text' : 'password'} name="password" required minLength={8} autoComplete="new-password" /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</button></label>
      {error && <p role="alert">{error}</p>}<div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={() => setAccountFor(null)}>Hủy</Button><Button type="submit" disabled={busy}>Tạo tài khoản</Button></div>
    </form></Modal>}
  </section>;
}
