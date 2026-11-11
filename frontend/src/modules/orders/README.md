# Order Management UI

POS có thực đơn, giỏ hàng, cập nhật số lượng, chốt đơn/phiên, thanh toán mô phỏng, hủy có lý do, tải phiếu mẫu và bảng lịch sử có phân trang.

Đã kết nối API qua `ordersApi.ts` (Thẻ KANBAN 3.2 — Đã hoàn thành):
- Tạo đơn (`POST /orders`) và thêm món (`POST /orders/{id}/items`).
- Cập nhật / xóa số lượng món (`PUT` / `DELETE /orders/{id}/items/{itemId}`).
- Chốt đơn (`POST /orders/{id}/checkout`) sang `PENDING_PAYMENT`.
- Ghi nhận thanh toán mô phỏng (`POST /orders/{id}/payments`) với header `Idempotency-Key` chống thanh toán trùng lặp.
- Hủy đơn hàng có lý do (`POST /orders/{id}/cancel`).
- Hiển thị tổng tiền authoritative tính từ máy chủ (`totalAmount`, `subtotal`, `taxAmount`), tự động fallback khi ngoại tuyến.
- Cơ chế làm mới (Refresh / Manual Sync) đồng bộ danh sách đơn hàng từ backend.
- Chống bấm gửi trùng (Anti-duplicate double-submit prevention) và xử lý lỗi mạng chuẩn RFC 7807 ProblemDetail.
- Cơ chế Optimistic UI và fallback thông minh đảm bảo hệ thống mượt mà cả khi online và khi chạy chế độ demo.
