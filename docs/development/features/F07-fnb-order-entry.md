# F07 — Đơn F&B và gọi món

- Trạng thái: IMPLEMENT / VERIFY, chưa VERIFIED; người dùng nghiệm thu giao diện chung sau F10.
- Yêu cầu: REQ-ORD-01–04, REQ-CAT-03; xem [yêu cầu nghiệp vụ](../../architecture/01-project-scope-and-requirements.md).
- Phạm vi: danh sách đơn theo tenant/chi nhánh; tạo đơn bàn F&B hoặc mang đi; thêm, tăng, giảm, xóa dòng món; giá snapshot và tổng tiền do backend trả về. F08 xử lý chốt, thanh toán và hủy; F09–F10 xử lý phiên giải trí.
- Acceptance: đơn chỉ xuất hiện đúng chi nhánh; bàn đang dùng không tạo đơn trùng; thao tác dòng theo ID dòng đơn, giữ snapshot; tổng tiền tính ở backend; lỗi API không tạo dữ liệu hay xác nhận thành công giả. Phải xác minh phân quyền và lỗi qua API/DB, và các luồng UI khi nghiệm thu chung.
- Bằng chứng 03/12/2026: Node 22 build, 10 test frontend API/mock/SSR pass; OrderPostgresIntegrationTest và FnbEndToEndAC01Test 5 test pass, không skip, dùng PostgreSQL test độc lập với Flyway validation. Chưa chạy browser E2E F07; test mock/SSR không chứng minh thao tác UI. Sonar CLI ECONNREFUSED cho các file đã sửa. Chưa VERIFIED.
