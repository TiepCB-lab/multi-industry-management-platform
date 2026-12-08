import { Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '@/shared/api/apiClient';
import { Button } from '@/shared/components/ui';
import { useAuth } from './AuthContext';
import { endSession } from './session';

export function ForcePasswordChangePage() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (newPassword.length < 8) {
      setError('Mật khẩu mới cần ít nhất 8 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiClient.put('/auth/password', { currentPassword, newPassword });
      endSession();
      await navigate('/login?passwordChanged=1', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu. Vui lòng thử lại.');
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: 'var(--ground)' }}>
      <div className="panel w-full max-w-md p-6 stack">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="eyebrow">BẢO MẬT TÀI KHOẢN</div>
            <h1 className="text-xl font-semibold" style={{ color: '#193f30' }}>Bắt buộc đổi mật khẩu</h1>
            <p className="muted mt-2 text-xs leading-relaxed">
              Tài khoản <strong>{session?.username}</strong> cần đổi mật khẩu mới trước khi bắt đầu sử dụng hệ thống. Sau khi đổi, bạn sẽ đăng nhập lại bằng mật khẩu mới.
            </p>
          </div>
          <span className="stat-icon"><KeyRound size={22} /></span>
        </div>

        <form className="stack" onSubmit={(e) => { void submit(e); }}>
          <label className="field">
            <span>Mật khẩu tạm thời / hiện tại</span>
            <input
              className="input"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Mật khẩu mới (tối thiểu 8 ký tự)</span>
            <input
              className="input"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Xác nhận mật khẩu mới</span>
            <input
              className="input"
              type={showPasswords ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </label>

          <button
            type="button"
            className="inline text-xs font-medium self-start"
            style={{ color: 'var(--accent)' }}
            onClick={() => setShowPasswords((prev) => !prev)}
          >
            {showPasswords ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>{showPasswords ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</span>
          </button>

          {error && <p role="alert" className="login-error m-0">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-2">
            <Button variant="secondary" disabled={busy} onClick={() => { void logout(); }}>
              <LogOut size={15} /> Đăng xuất
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Đang cập nhật…' : 'Đổi mật khẩu & tiếp tục'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
