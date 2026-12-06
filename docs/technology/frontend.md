# Frontend MIMP

Frontend là React 19, TypeScript và Vite, dùng React Router, TanStack Query và Axios. Phiên xác thực và chi nhánh được cấp lấy từ backend; bảo mật và phân quyền thực thi ở server.

Trong working tree ngày 06/12/2026, các route chính sử dụng `DashboardPage`, `ResourcesPage`, `SessionsPage`, `OrdersPage`, `LiveReportsPage`, `CatalogPage`, `StaffAccountsPage` và `SettingsPage`. Ngành F&B không dùng màn hình phiên tính giờ.

`ResourcesPage` và `FloorPlanView` đọc khu vực, sơ đồ và trạng thái vận hành từ API; bản nháp chỉ được lưu chính thức khi gửi thành công tới server. Query được phân biệt theo tenant và chi nhánh. `shared/store/workspace.tsx` và seed vẫn tồn tại cho thành phần demo cũ, không đại diện cho nguồn dữ liệu của các luồng server hiện hành. Chi tiết: [sơ đồ mặt bằng](../architecture/12-resource-floor-plans.md).

Báo cáo đọc analytics được cập nhật theo batch ETL, không phải luồng realtime. Thanh toán được ghi nhận mô phỏng. Giao diện ẩn thao tác theo quyền nhưng server vẫn là ranh giới xác thực.

## Chạy local

Yêu cầu Node.js 22.12 trở lên và backend đã khởi động.

```powershell
cd frontend
npm install
npm run dev
```

Vite mặc định chạy tại `http://localhost:5173` và proxy `/api` tới backend cổng 8080. `npm run build` kiểm tra TypeScript và tạo bản build. Xem [README](../../README.md) để chạy PostgreSQL/backend.

Phân công chính thức và trạng thái công việc xem [Trello](https://trello.com/b/VUG52uno); [bản đối chiếu](../project-management/PHAN-CONG-TRELLO.md) là ảnh chụp, không tự đồng bộ.
