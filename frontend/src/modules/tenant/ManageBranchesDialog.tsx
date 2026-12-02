import { useState, type SubmitEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getCurrentUser } from '@/modules/auth/authApi';
import { useAuth } from '@/modules/auth/AuthContext';
import { readSession } from '@/modules/auth/session';
import { updateBranch, type Branch, type BranchInput } from '@/shared/api/managementApi';
import { Button, Modal } from '@/shared/components/ui';

export function ManageBranchesDialog({ branches, onClose, onAdd, onSelect }: Readonly<{ branches: Branch[]; onClose: () => void; onAdd: () => void; onSelect: (id: string) => void }>) {
  const { session, reconcileProfile } = useAuth();
  const client = useQueryClient();
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState<BranchInput>({ code: '', name: '', address: '', phone: '', isActive: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const edit = (branch: Branch) => {
    setEditing(branch);
    setForm({ code: branch.code, name: branch.name, address: branch.address ?? '', phone: branch.phone ?? '', isActive: branch.isActive });
    setError(''); setNotice('');
  };
  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || !session || busy) return;
    const token = session.accessToken;
    setBusy(true); setError('');
    try {
      await updateBranch(editing.id, { ...form, code: form.code.trim(), name: form.name.trim(), address: form.address.trim(), phone: form.phone.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật chi nhánh.');
      setBusy(false); return;
    }
    setEditing(null);
    try {
      const profile = await getCurrentUser();
      if (readSession()?.accessToken === token) reconcileProfile(profile, token);
      await client.invalidateQueries({ queryKey: ['branches', session.tenantId] });
      const activeBranchChanged = session.activeBranchId && !profile.branchIds.includes(session.activeBranchId);
      const nextBranch = branches.find(branch => branch.id === profile.branchIds[0]);
      setNotice(activeBranchChanged
        ? `Đã cập nhật chi nhánh. Chi nhánh đang làm việc không còn khả dụng. ${nextBranch ? `Đã chuyển sang ${nextBranch.name}.` : 'Bạn chưa còn chi nhánh được cấp quyền.'}`
        : 'Đã cập nhật chi nhánh.');
    } catch {
      setNotice('Đã lưu chi nhánh, nhưng chưa thể cập nhật danh sách. Vui lòng tải lại trang.');
    } finally { setBusy(false); }
  };

  return <Modal title={editing ? 'Chỉnh sửa chi nhánh' : 'Quản lý chi nhánh'} description="Các chi nhánh thuộc doanh nghiệp hiện tại." onClose={() => { if (!busy) onClose(); }} wide>
    {editing ? <form className="stack" onSubmit={event => { void save(event); }}>
      <label className="field"><span className="label">Mã chi nhánh</span><input className="input" value={form.code} maxLength={50} required onChange={event => setForm({ ...form, code: event.target.value })} /></label>
      <label className="field"><span className="label">Tên chi nhánh</span><input className="input" value={form.name} maxLength={255} required onChange={event => setForm({ ...form, name: event.target.value })} /></label>
      <label className="field"><span className="label">Địa chỉ</span><input className="input" value={form.address} maxLength={2000} onChange={event => setForm({ ...form, address: event.target.value })} /></label>
      <label className="field"><span className="label">Số điện thoại</span><input className="input" value={form.phone} maxLength={20} onChange={event => setForm({ ...form, phone: event.target.value })} /></label>
      <label><input type="checkbox" checked={form.isActive} onChange={event => setForm({ ...form, isActive: event.target.checked })} /> Chi nhánh đang hoạt động</label>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <div className="branch-actions"><Button type="submit" disabled={busy || !form.code.trim() || !form.name.trim()}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</Button><Button variant="secondary" disabled={busy} onClick={() => setEditing(null)}>Quay lại</Button></div>
    </form> : <div className="stack">
      {notice && <output role="status" className="info-note">{notice}</output>}
      {branches.length === 0 && <p>Doanh nghiệp chưa có chi nhánh.</p>}
      <div className="branch-list">{branches.map(branch => <div className="branch-row" key={branch.id}>
        <div className="branch-row-details"><strong>{branch.name}</strong><span>{branch.code}{branch.address ? ` · ${branch.address}` : ''}</span><span>{branch.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}{branch.id === session?.activeBranchId ? ' · Đang làm việc' : ''}</span></div>
        <div className="branch-actions">{branch.id !== session?.activeBranchId && branch.isActive && session?.branchIds.includes(branch.id) && <Button variant="secondary" size="sm" onClick={() => onSelect(branch.id)}>Chọn</Button>}<Button variant="secondary" size="sm" onClick={() => edit(branch)}>Chỉnh sửa</Button></div>
      </div>)}</div>
      <div><Button onClick={onAdd}>+ Thêm chi nhánh</Button></div>
    </div>}
  </Modal>;
}
