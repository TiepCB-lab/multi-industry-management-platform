# Resource Management UI

`ResourcesPage.tsx` hiện hiển thị danh sách bàn/phòng của chi nhánh được chọn và dùng API để thêm, sửa dữ liệu.

`FloorPlanView.tsx` là phần giao diện sơ đồ mẫu còn trong mã nguồn, chưa được nối vào màn hình hiện tại. Bản mẫu lưu sơ đồ trong localStorage cùng demo workspace; chưa lưu trên server hoặc đồng bộ với tài nguyên thật.

Danh sách bàn/phòng đã dùng API để đọc và cập nhật dữ liệu. Còn cần kiểm tra tích hợp xung đột và trạng thái máy chủ; lưu sơ đồ phía server, RBAC editor/viewer và optimistic version. Lịch đặt chỗ chi tiết chưa được triển khai. Xem `docs/architecture/12-resource-floor-plans.md` và `docs/frontend-ui-guide.md` tại gốc repo.
