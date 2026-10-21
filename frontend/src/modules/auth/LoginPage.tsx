export function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-bold text-slate-800">Đăng nhập hệ thống</h1>
        <p className="mt-1 text-sm text-slate-500">
          Multi-Industry Management Platform
        </p>
        <p className="mt-4 rounded bg-slate-50 p-3 text-xs text-slate-600">
          TODO: Triển khai form nhập tài khoản, mật khẩu và kết nối API <code>/api/v1/auth/login</code>.
        </p>
      </div>
    </main>
  );
}
