# Workflow feature-driven và vertical slicing

1. Chọn đúng một feature trong [roadmap](FEATURE_ROADMAP.md), xác nhận yêu cầu, actor, ngành, owner, dependency và ranh giới. Không tự chuyển feature khi chưa có yêu cầu.
2. Tạo bản sao [template](features/_TEMPLATE.md); đọc source, contract, migration và test liên quan, truy vấn Graphify theo AGENTS; nêu trạng thái từng tầng và rủi ro, các giả định cần quyết định.
3. Chia thành lát cắt có giá trị có thể kiểm chứng qua UI → API → DB khi feature có UI; viết acceptance criteria dạng điều kiện, thao tác, kết quả, bao gồm phân quyền và lỗi. Các feature hạ tầng dùng gate phù hợp thay cho UI nghiệp vụ.
4. Tái sử dụng code đang hoạt động; triển khai chỉ trong phạm vi đã giao. Phát hiện dependency thuộc owner khác thì ghi blocker và phối hợp, không tự mở rộng phạm vi.
5. Chạy test theo mức rủi ro trên DB riêng; xác nhận test thực sự chạy, số pass/fail/skip và dữ liệu. Đối chiếu API, DB, UI, reload và localStorage khi liên quan. Ghi ngày, commit/working tree, lệnh, môi trường và bằng chứng.
6. Đối chiếu [Definition of Done](DEFINITION_OF_DONE.md), cập nhật inventory, known issues và active feature. Chỉ chuyển VERIFIED khi mọi AC áp dụng đã đạt hoặc có ngoại lệ NON-BLOCKING được người dùng phê duyệt rõ ràng; blocker vẫn mở thì giữ chưa đạt. Review/acceptance là quyết định của người có thẩm quyền.

Trạng thái triển khai và trạng thái xác minh là hai trục độc lập. Gợi ý xác minh: NOT_RUN → PARTIAL → VERIFIED hoặc BLOCKED; VERIFIED luôn gắn phạm vi và bằng chứng, không suy ra từ tên test, TODO, source hoặc thẻ Trello.

**BLOCKING**: lỗi, rủi ro hoặc thiếu bằng chứng ảnh hưởng mục tiêu nghiệm thu hay an toàn theo phạm vi đã thống nhất; tiếp tục điều tra và giữ gate đóng. **NON-BLOCKING**: vấn đề được chứng minh không ảnh hưởng mục tiêu nghiệm thu hiện tại; không mặc định bỏ qua. Muốn hoãn, cần phê duyệt rõ ràng của người dùng, ghi tác động, bằng chứng, người quyết định, owner và việc tiếp theo. Nếu AC có ngoại lệ đã được chấp thuận, ghi `ACCEPTED WITH EXCEPTION`, không ghi PASS hay sửa tiêu chí để che phần chưa hoàn tất.
