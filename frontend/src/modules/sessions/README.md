# Session Management Module (Phân hệ Phiên sử dụng Bi-a & Karaoke)

Giao diện quản lý phiên thời gian thực tế, tích hợp trực tiếp với Spring Boot Modular Monolith Backend theo hợp đồng API tại Nhiệm vụ **4.2 (Thành viên 2 - TV2)**.

## 1. Kiến trúc Tích hợp API (`sessionsApi.ts`)

Module kết nối trực tiếp với backend qua các API endpoints:
- `POST /api/v1/sessions/start`: Mở phiên mới cho bàn bi-a (`TABLE_BILLIARDS`) hoặc phòng karaoke (`ROOM_KARAOKE`). Server tự động tạo Đơn hàng liên kết 1-1, lưu bản snapshot cấu hình tính cước `pricingSnapshot` và chuyển bàn sang trạng thái `OCCUPIED`.
- `POST /api/v1/sessions/{id}/end`: Chốt phiên sử dụng. Máy chủ tính toán thời lượng (`durationMinutes`) và tiền cước chính thức (`timeCharge`) theo quy tắc làm tròn block từ snapshot giá, cập nhật vào đơn hàng và chuyển đơn sang `PENDING_PAYMENT`.
- `POST /api/v1/sessions/{id}/cancel`: Hủy phiên an toàn khi chưa có món ăn trong đơn, trả bàn/phòng về trạng thái `AVAILABLE`.
- `POST /api/v1/sessions/{id}/transfer`: Chuyển phiên sang bàn/phòng hợp lệ với bảng giá được chọn; phiên cũ chốt đoạn sử dụng và đơn liên kết được giữ.
- `GET /api/v1/sessions/{id}`: Truy vấn thông tin chi tiết một phiên sử dụng.
- `GET /api/v1/sessions?branchId={branchId}&status={status}`: Tải danh sách toàn bộ phiên của chi nhánh theo trạng thái (`ACTIVE`, `COMPLETED`, `CANCELLED`).

## 2. Tiêu chí Nghiệm thu Nhiệm vụ 4.2 (WBS-2026-10-16)

1. **Nối trạng thái bàn/phòng, bắt đầu/kết thúc và gọi thêm món theo contract:**
   - Liên kết trực tiếp giữa `resourcesApi` và `sessionsApi`: chỉ cho phép mở phiên trên bàn bi-a và phòng karaoke đang ở trạng thái `AVAILABLE` hoặc `RESERVED`.
   - Mỗi phiên liên kết 1-1 với một đơn hàng. Cho phép gọi thêm món ăn, nước uống ngay trên modal của phiên bằng cách gọi `ordersApi.addItemToOrder`.
   - Kết thúc phiên chuyển trạng thái đơn hàng sang `PENDING_PAYMENT`, sẵn sàng chuyển sang POS để thanh toán và giải phóng bàn.
2. **Đồng hồ UI chỉ hiển thị; server quyết định thời lượng và tiền:**
   - Đồng hồ trên trình duyệt cập nhật tự động mỗi 15 giây để nhân viên theo dõi thời gian chơi tạm tính.
   - Banner cảnh báo và quy tắc rõ ràng: Thời lượng tính tiền và cước giờ chính thức luôn do máy chủ tính toán và trả về trong phản hồi `endSession`.
3. **Refresh/reconnect giữ đúng phiên; hỗ trợ chuyển tài nguyên:**
   - Khi refresh trình duyệt (F5) hoặc kết nối lại, hệ thống đồng bộ dữ liệu phiên qua query params URL (`?session=<id>`) và API server, bảo toàn phiên đang chạy.
   - Khi chuyển tài nguyên, hệ thống chốt đoạn phiên cũ, mở đoạn mới và giữ cùng đơn; xem `SessionService.transferSession` để đối chiếu các guard.
