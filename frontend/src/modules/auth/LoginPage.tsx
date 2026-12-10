import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { login } from './authApi';
import { useAuth } from './AuthContext';

export function LoginPage() {
  const { session, restoring, login: saveSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const passwordChanged = searchParams.get('passwordChanged') === '1';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim() || !password || loading) return;
    setError(''); setLoading(true);
    try {
      const result = await login(username.trim(), password);
      saveSession(result);
      setPassword('');
      await navigate('/', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể đăng nhập. Vui lòng thử lại.');
    } finally { setLoading(false); }
  }
  if (restoring) return <p>Đang xác thực phiên…</p>;
  if (session) return <Navigate to="/" replace />;
  return (
    <div className="login-page">
      <section className="login-story" aria-label="Giới thiệu MIMP">
        <div className="brand brand-light"><span className="brand-mark"><span /><span /><span /><span /></span><span>mimp.</span></div>
        <div className="login-copy">
          <h1>Quản lý gọn hơn.<br />Kinh doanh <em>thảnh thơi hơn.</em></h1>
          <p>Từ ly cà phê đầu ngày đến phiên chơi cuối tối.<br />Mọi hoạt động kinh doanh, trong một không gian.</p>
          <div className="login-industries" aria-label="Các ngành kinh doanh">
            <span>F&amp;B</span><span>Bi-a</span><span>Karaoke</span>
          </div>
        </div>
        <div className="login-story-footer"><span>MIMP · Multi-Industry Management Platform</span><span>Không gian cho công việc mỗi ngày</span></div>
      </section>
      <section className="login-form" aria-labelledby="login-heading">
        <div className="login-form-inner">
          <div className="login-form-brand"><span className="brand-mark"><span /><span /><span /><span /></span><span>mimp.</span></div>
          <h2 id="login-heading">Chào mừng bạn trở lại.</h2>
          <p className="login-intro">Đăng nhập để bắt đầu làm việc.</p>
          {passwordChanged && <output className="login-success">Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.</output>}
          <form onSubmit={submit}>
            <label className="field"><span>Tên đăng nhập</span><input className="input" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
            <label className="field"><span>Mật khẩu</span><input className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
            {error && <p role="alert" className="login-error">{error}</p>}
            <button className="button button-primary login-submit" type="submit" disabled={loading}>{loading ? 'Đang đăng nhập…' : 'Đăng nhập'} <ArrowRight size={18} /></button>
          </form>
          <div className="login-demo-note"><ShieldCheck size={20} /><p><strong>Không gian làm việc</strong>Đăng nhập để xem dữ liệu của doanh nghiệp và chi nhánh được cấp quyền.</p></div>
          <div className="login-features"><span><Check size={14} /> Đa chi nhánh</span><span><Check size={14} /> Đa ngành</span><span><Check size={14} /> Dễ sử dụng</span></div>
        </div>
        <span className="login-form-footer">MIMP · Không gian quản lý kinh doanh</span>
      </section>
    </div>
  );
}
