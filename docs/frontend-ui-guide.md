# Hướng dẫn giao diện MIMP

Tài liệu mô tả các màn hình đang kết nối backend trong working tree ngày 06/12/2026. Cần đăng nhập và chọn chi nhánh được cấp quyền; dữ liệu thật do máy chủ cung cấp.

- **Tổng quan:** số liệu vận hành của chi nhánh, theo quyền tài khoản.
- **Quản lý bàn/phòng:** danh sách, dạng thẻ và sơ đồ. Owner/Quản lý quản lý khu vực và bố trí; tài nguyên chưa bố trí vẫn tồn tại.
- **Phiên sử dụng:** với bi-a/karaoke, chọn bàn/phòng và bảng giá khi mở phiên; theo dõi thời gian, gọi món và kết thúc phiên. Backend tính tiền chính thức.
- **Bán hàng & đơn hàng:** tạo đơn F&B, gọi món, chốt đơn và ghi nhận thanh toán mô phỏng; bi-a/karaoke tạo đơn liên kết khi mở phiên.
- **Sản phẩm & dịch vụ:** danh mục và giá mặt hàng.
- **Báo cáo & phân tích:** đọc dữ liệu analytics đã được ETL nạp theo batch; số mới có thể chưa xuất hiện ngay.
- **Nhân viên:** hồ sơ nhân viên có thể tồn tại không cần tài khoản; tài khoản làm việc và chi nhánh được quản lý theo quyền.
- **Cấu hình:** dành cho owner theo quyền hiện có.

Ở sơ đồ, kéo thả đối tượng và lưu bản nháp theo khu vực; gỡ vị trí không xóa bàn/phòng hay đơn, phiên. Khi có thay đổi chưa lưu, giao diện cảnh báo khi rời trang. Tham khảo [kiến trúc sơ đồ](architecture/12-resource-floor-plans.md).

Thanh toán hiện là ghi nhận mô phỏng; không kết nối cổng MoMo/ngân hàng và không tự xác nhận giao dịch thực.
