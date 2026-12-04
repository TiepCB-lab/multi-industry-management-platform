import { useState, type SubmitEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getCurrentUser } from '@/modules/auth/authApi';
import { useAuth } from '@/modules/auth/AuthContext';
import { readSession } from '@/modules/auth/session';
import { createBranch } from '@/shared/api/managementApi';
import { Button, Modal } from '@/shared/components/ui';

export function CreateBranchDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const { session, reconcileProfile, selectBranch } = useAuth();
  const client = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [created, setCreated] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const refresh = async (branch: { id: string; name: string }, token: string) => {
    const profile = await getCurrentUser();
    if (readSession()?.accessToken !== token || !profile.branchIds.includes(branch.id)) {
      throw new Error('Chi nhánh đã được tạo, nhưng chưa thể cập nhật quyền. Vui lòng tải lại trang.');
    }
    reconcileProfile(profile, token);
    selectBranch(branch.id);
    await client.invalidateQueries({ queryKey: ['branches', profile.tenantId] });
    onClose();
  };

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const token = session?.accessToken;
    if (!token || busy) return;
    setBusy(true); setError('');
    try {
      const branch = created ?? await createBranch({ code: code.trim(), name: name.trim(), address: address.trim(), phone: phone.trim(), isActive: true });
      setCreated(branch);
      await refresh(branch, token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo chi nhánh. Vui lòng thử lại.');
    } finally { setBusy(false); }
  };

  let submitLabel = 'Tạo chi nhánh';
  if (busy) submitLabel = 'Đang xử lý…';
  else if (created) submitLabel = 'Cập nhật danh sách';

  return <Modal title="Thêm chi nhánh" description="Chi nhánh mới thuộc doanh nghiệp hiện tại." closeOnBackdrop={false} onClose={() => { if (!busy) onClose(); }}>
    <form className="stack" onSubmit={event => { void submit(event); }}>
      {created ? <p>Đã tạo <strong>{created.name}</strong>. Hãy thử cập nhật lại danh sách chi nhánh.</p> : <>
        <label className="field"><span className="label">Mã chi nhánh</span><input className="input" value={code} onChange={event => setCode(event.target.value)} maxLength={50} required /></label>
        <label className="field"><span className="label">Tên chi nhánh</span><input className="input" value={name} onChange={event => setName(event.target.value)} maxLength={255} required /></label>
        <label className="field"><span className="label">Địa chỉ (không bắt buộc)</span><input className="input" value={address} onChange={event => setAddress(event.target.value)} maxLength={2000} /></label>
        <label className="field"><span className="label">Số điện thoại (không bắt buộc)</span><input className="input" value={phone} onChange={event => setPhone(event.target.value)} maxLength={20} /></label>
      </>}
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={busy || (!created && (!code.trim() || !name.trim()))}>{submitLabel}</Button><Button variant="secondary" disabled={busy} onClick={onClose}>Đóng</Button></div>
    </form>
  </Modal>;
}
