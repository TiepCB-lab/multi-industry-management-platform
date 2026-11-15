# Cách dùng board công việc

Board: https://trello.com/b/VUG52uno

Ngày bắt đầu dự án: 16/10/2026. Hạn bàn giao tạm thời: 20/12/2026.

## Quy trình

Kho việc → Tuần này → Đang làm → Chờ kiểm tra → Hoàn thành.

- Kho việc chứa các đầu ra chưa bắt đầu, xếp theo hạn hoàn thành tăng dần; cùng hạn giữ thứ tự phụ thuộc/ưu tiên. Thẻ hướng dẫn ở đầu, phần mở rộng chưa có hạn ở cuối. Đây là thứ tự hiện tại; sau khi đổi hạn cần sắp xếp lại danh sách.
- Tuần này là danh sách ưu tiên 26–30/10, chưa có nghĩa đã bắt đầu. Hai thành viên cần xác nhận lịch và năng lực trước khi cam kết.
- Mỗi người chỉ có tối đa 2 thẻ Đang làm. Nếu bị chặn, ghi ngắn lý do và liên kết thẻ phụ thuộc.
- Chờ kiểm tra cần có PR/commit và bằng chứng test. Khi cả hai người có mặt, review chéo; trong thời gian thiếu người, ghi rõ ai đã kiểm tra.
- Chỉ chuyển Hoàn thành khi đạt tiêu chí. Giữ nguyên trạng thái hoàn thành người dùng đã đặt trước khi chỉnh board.

## Quy cách thẻ

Tiêu đề diễn tả một kết quả kiểm tra được; không có mã WBS hoặc tên người. Mô tả gồm một câu kết quả, file/module liên quan và liên kết phụ thuộc. Mọi tiêu chí nghiệm thu đặt trong checklist Trello tên "Xong khi", tối đa 3 mục; không lặp lại dưới dạng gạch đầu dòng trong mô tả. Giữ nguyên các mục đã tích khi chỉnh thẻ. Công việc gần thời điểm triển khai được tách nhỏ. Công việc xa hạn là gói backlog; tách tiếp trước khi kéo vào Tuần này, tránh tạo quá nhiều thẻ ngay từ đầu.

Nhóm nhãn: Backend, Frontend, Data, Testing, Planning & Design, Documentation & Delivery. Người phụ trách dùng Members. TV1 là Bảo Tiệp Cù (@botipcu); TV2 là Âu Nguyễn (@aunguyn3), đã có quyền Member trên board. Danh sách gán từng thẻ nằm trong [PHAN-CONG-TRELLO.md](PHAN-CONG-TRELLO.md). Phân công gốc được giữ trong WBS và manifest, không đưa tên vào tiêu đề.

Gắn nhãn theo đầu ra chính. Planning & Design dành cho phạm vi, ERD và hợp đồng API; Testing dành cho kiểm chứng, đối soát và nghiệm thu; Documentation & Delivery gộp báo cáo, demo, đóng gói và bàn giao. Chỉ dùng hai nhãn khi có hai đầu ra rõ ràng, như Chốt UAT và báo cáo cuối. Lưu sơ đồ lên server và khóa đồng thời tài nguyên thuộc Backend.

## Lịch sau rà soát 25/10

- 26/10–02/11: Docker, seed, xác thực, cách ly dữ liệu và kết nối đăng nhập.
- 02–13/11: danh mục, tài nguyên, định giá, đơn hàng và thanh toán.
- 16–25/11: phiên sử dụng, cấu hình, dashboard và transform/extract.
- 26/11–03/12: ETL, báo cáo, đối soát và kiểm thử bản tích hợp.
- 04–07/12: đóng gói bản đầu và tài liệu demo.
- 08–18/12: sửa lỗi, UAT cuối, hoàn thiện báo cáo.
- 20/12: bàn giao tạm thời.

### Bổ sung sau rà soát nghiệp vụ 15/11

- 16–19/11: [ràng buộc ngành ở backend](https://trello.com/c/7KGnh1j0) — Bảo Tiệp dự kiến.
- 20–23/11: [cập nhật cấu hình và tài nguyên frontend](https://trello.com/c/BZLEJxhX) — Bảo Tiệp dự kiến, sau backend.
- 24–26/11: [kiểm thử ba ngành và dữ liệu mẫu](https://trello.com/c/siY8pvRD) — Âu dự kiến, Bảo Tiệp review; hoàn thành trước nghiệm thu F&B, bi-a và karaoke.

Các hạn mới là lịch dự kiến theo phụ thuộc, chưa phải xác nhận năng lực từng người. Giữ các hạn hiện có vì chưa xác định cần thay đổi; tiến độ ETL đã bắt đầu có thể tiếp tục song song. Người phụ trách các thẻ mới đã được gán trên Trello. Xem [quy tắc ngành](../architecture/01-project-scope-and-requirements.md#13-làm-rõ-đa-ngành-quyết-định-ngày-15112026).

Đây là lịch đề xuất dựa trên mã nguồn còn TODO, không phải tiến độ thực tế đã xác nhận. Các hạn cũ trong WBS được giữ làm lịch sử. Các công việc còn lớn trong backlog cần chia tiếp khi có ước lượng của người phụ trách. Không tự đưa sơ đồ backend, chuyển bàn hoặc quản lý nhân sự đầy đủ vào phạm vi cam kết.

## Lưu trữ và truy vết

- `WBS-2026-10-16.md`: bản kế hoạch WBS trước khi chuyển board.
- `trello-before-kanban-2026-10-25.json`: snapshot thẻ và danh sách trước khi đổi.
- `kanban-plan-2026-10-25.json`: ánh xạ nội bộ từ WBS sang công việc, phạm vi, vai trò và hạn mới.

Các mốc sprint cũ được archive để có thể khôi phục. Một thẻ kế hoạch chung thay cho bảy thẻ mốc trên board vận hành.
