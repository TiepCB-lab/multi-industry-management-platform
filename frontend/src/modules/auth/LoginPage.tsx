import { ArrowRight, Check, Layers3, ShieldCheck } from 'lucide-react';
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
      await navigate('/dashboard', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể đăng nhập. Vui lòng thử lại.');
    } finally { setLoading(false); }
  }
  if (restoring) return <p>Đang xác thực phiên…</p>;
  if (session) return <Navigate to="/dashboard" replace />;
  return <div className="login-page"><section className="login-story"><div className="brand brand-light"><span className="brand-mark"><span /><span /><span /><span /></span><span>mimp.</span></div><div className="login-copy"><div className="eyebrow">MỘT KHÔNG GIAN, NHIỀU KHẢ NĂNG</div><h1>Quản lý gọn hơn.<br />Kinh doanh <em>thảnh thơi hơn.</em></h1><p>Từ ly cà phê đầu ngày đến phiên chơi cuối tối.<br />Mọi hoạt động kinh doanh, trong một không gian.</p><div className="login-illustration" aria-hidden="true"><div className="mini-window"><span className="mini-dot" /><span className="mini-dot" /><span className="mini-dot" /><div className="mini-chart">{[42, 65, 48, 82, 63, 94, 76, 100].map((h, i) => <span key={i} style={{ height: `${h}%` }} />)}</div><strong>Một ngày kinh doanh hiệu quả</strong><small>F&B · Billiards · Karaoke</small></div><div className="floating-label"><Check size={18} /> Mọi thứ trong tầm tay</div></div></div><span className="login-copyright">MIMP · Multi-Industry Management Platform</span></section><section className="login-form"><div className="login-form-inner"><span className="login-app-icon"><Layers3 size={30} /></span><h2>Không gian của bạn đã sẵn sàng.</h2><p className="muted">Đăng nhập để bắt đầu làm việc.</p>{passwordChanged && <output className="block mt-4 p-3 rounded-lg text-xs" style={{ background: '#eaf4ed', color: '#176547', border: '1px solid #c7e2d0' }}>Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.</output>}<form onSubmit={submit}><label className="field mt-8"><span>Tên đăng nhập</span><input className="input" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label><label className="field mt-5"><span>Mật khẩu</span><input className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>{error && <p role="alert" className="login-error">{error}</p>}<button className="button button-primary w-full mt-5" type="submit" disabled={loading}>{loading ? 'Đang đăng nhập…' : 'Đăng nhập'} <ArrowRight size={18} /></button></form><div className="login-demo-note"><ShieldCheck size={20} /><p><strong>Không gian làm việc</strong>Đăng nhập để xem dữ liệu của doanh nghiệp và chi nhánh được cấp quyền.</p></div><div className="login-features"><span><Check size={14} /> Đa chi nhánh</span><span><Check size={14} /> Đa ngành</span><span><Check size={14} /> Dễ sử dụng</span></div></div><span className="muted text-xs">Thiết kế cho công việc mỗi ngày.</span></section></div>;
}
