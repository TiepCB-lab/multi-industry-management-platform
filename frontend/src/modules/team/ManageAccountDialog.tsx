import { useState, type SubmitEvent } from 'react';
import { apiClient } from '@/shared/api/apiClient';
import { Button, Modal } from '@/shared/components/ui';
import type { Branch } from '@/shared/api/managementApi';
import type { Account } from './StaffAccountsPage';

export function ManageAccountDialog({ account, branches, isOwner, onClose, onUpdated }: Readonly<{ account: Account; branches: Branch[]; isOwner: boolean; onClose: () => void; onUpdated: () => Promise<void> }>) {
  const [role, setRole] = useState(account.roles[0]);
  const [status, setStatus] = useState(account.status);
  const [branchIds, setBranchIds] = useState(account.branchIds);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { await apiClient.put(`/staff-accounts/${account.id}`, { role, status, branchIds }); await onUpdated(); setNotice('Đã cập nhật tài khoản.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thể cập nhật tài khoản.'); }
    finally { setBusy(false); }
  };
  const resetPassword = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = String(new FormData(form).get('password') ?? '');
    setBusy(true); setError(''); setNotice('');
    try { await apiClient.put(`/staff-accounts/${account.id}/password`, { password }); form.reset(); setNotice('Đã đặt lại mật khẩu. Các phiên cũ đã hết hiệu lực.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.'); }
    finally { setBusy(false); }
  };
  return <Modal title={`Quản lý ${account.fullName}`} description="Thay đổi vai trò, chi nhánh và trạng thái tài khoản." onClose={() => { if (!busy) onClose(); }}>
    <form className="stack" onSubmit={event => void save(event)}>
      <label className="field"><span className="label">Vai trò</span><select className="select" disabled={account.linkedProfile} value={role} onChange={e => setRole(e.target.value)}>{account.roles.includes('ROLE_STAFF') && <option value="ROLE_STAFF">Nhân viên (tài khoản hiện có)</option>}<option value="ROLE_CASHIER">Thu ngân</option>{isOwner && <option value="ROLE_BRANCH_MANAGER">Quản lý chi nhánh</option>}</select></label>
      <label className="field"><span className="label">Trạng thái</span><select className="select" value={status} onChange={e => setStatus(e.target.value)}><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Ngừng hoạt động</option></select></label>
      <fieldset className="field" disabled={account.linkedProfile}><legend className="label">Chi nhánh được cấp</legend>{branches.filter(branch => branch.isActive).map(branch => <label key={branch.id}><input type="checkbox" checked={branchIds.includes(branch.id)} onChange={e => setBranchIds(e.target.checked ? [...branchIds, branch.id] : branchIds.filter(id => id !== branch.id))} /> {branch.name}</label>)}</fieldset>
      {account.linkedProfile && <p className="muted">Đổi chi nhánh trong hồ sơ nhân viên. Vai trò của tài khoản đã liên kết chưa thể thay đổi tại đây.</p>}
      <Button type="submit" disabled={busy}>Lưu quyền và trạng thái</Button>
    </form>
    <form className="stack mt-5" autoComplete="off" onSubmit={event => void resetPassword(event)}>
      <div className="field"><span className="label">Tài khoản đặt lại mật khẩu</span><strong className="text-sm">{account.username}</strong></div>
      <input className="sr-only" type="text" name="username" autoComplete="username" value={account.username} readOnly tabIndex={-1} aria-hidden="true" />
      <label className="field"><span className="label">Mật khẩu mới</span><input className="input" type="password" name="password" minLength={8} required autoComplete="new-password" /><span className="muted text-xs">Ít nhất 8 ký tự. Các phiên đăng nhập cũ sẽ bị ngắt.</span></label>
      <Button type="submit" disabled={busy}>Đặt lại mật khẩu</Button>
    </form>
    {error && <p role="alert" className="text-rose-700">{error}</p>}{notice && <p role="status">{notice}</p>}
  </Modal>;
}
