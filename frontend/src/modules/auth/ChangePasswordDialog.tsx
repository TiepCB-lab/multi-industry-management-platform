import { useState, type SubmitEvent } from 'react';
import { apiClient } from '@/shared/api/apiClient';
import { Button, Modal } from '@/shared/components/ui';
import { endSession } from './session';

function readFormText(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === 'string' ? value : '';
}

export function ChangePasswordDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const currentPassword = readFormText(data, 'currentPassword');
    const newPassword = readFormText(data, 'newPassword');
    if (newPassword !== readFormText(data, 'confirmPassword')) { setError('Mật khẩu xác nhận chưa khớp.'); return; }
    setBusy(true); setError('');
    try { await apiClient.put('/auth/password', { currentPassword, newPassword }); endSession(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.'); setBusy(false); }
  };
  return <Modal title="Đổi mật khẩu" description="Sau khi đổi, bạn cần đăng nhập lại trên các thiết bị." onClose={() => { if (!busy) onClose(); }}>
    <form className="stack" onSubmit={event => void submit(event)}>
      <label className="field"><span className="label">Mật khẩu hiện tại</span><input className="input" name="currentPassword" type="password" autoComplete="current-password" required /></label>
      <label className="field"><span className="label">Mật khẩu mới</span><input className="input" name="newPassword" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label className="field"><span className="label">Nhập lại mật khẩu mới</span><input className="input" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required /></label>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button><Button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Đổi mật khẩu'}</Button></div>
    </form>
  </Modal>;
}
