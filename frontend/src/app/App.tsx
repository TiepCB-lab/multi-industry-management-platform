import { BrowserRouter, Routes, Route, Link, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DashboardPage } from "@/modules/dashboard/DashboardPage";
import { LoginPage } from "@/modules/auth/LoginPage";
import { ResourcesPage } from "@/modules/resources/ResourcesPage";
import { SessionsPage } from "@/modules/sessions/SessionsPage";
import { OrdersPage } from "@/modules/orders/OrdersPage";
import { ReportsPage } from "@/modules/reports/ReportsPage";

// Khởi tạo QueryClient với cấu hình chuẩn cho ứng dụng quản trị
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000, // 1 phút
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
          {/* Thanh điều hướng chính (Top Navigation Bar) */}
          <header className="border-b border-slate-200 bg-white shadow-xs">
            <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
              <div className="flex items-center gap-6">
                <Link to="/" className="text-lg font-bold tracking-tight text-indigo-600">
                  MIMP Platform
                </Link>
                <nav className="flex items-center gap-1 text-sm font-medium">
                  <Link
                    to="/dashboard"
                    className="rounded-md px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    Tổng quan
                  </Link>
                  <Link
                    to="/resources"
                    className="rounded-md px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    Bàn / Phòng
                  </Link>
                  <Link
                    to="/sessions"
                    className="rounded-md px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    Phiên Bi-a / Karaoke
                  </Link>
                  <Link
                    to="/orders"
                    className="rounded-md px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    Đơn hàng
                  </Link>
                  <Link
                    to="/reports"
                    className="rounded-md px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    Báo cáo
                  </Link>
                </nav>
              </div>
              <div className="flex items-center gap-3">
                <Link
                  to="/login"
                  className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Đăng nhập
                </Link>
              </div>
            </div>
          </header>

          {/* Nội dung các Route */}
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/resources" element={<ResourcesPage />} />
              <Route path="/sessions" element={<SessionsPage />} />
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
