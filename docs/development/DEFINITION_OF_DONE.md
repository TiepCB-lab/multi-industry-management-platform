# Definition of Done / Quality Gate

Feature chỉ được đề xuất nghiệm thu khi:

- Có requirement/nguồn, actor, ngành, ranh giới, dependency và AC có thể quan sát; khác biệt với thiết kế và giả định đã được quyết định.
- Luồng chính, lỗi, RBAC, tenant/branch và dữ liệu lịch sử được kiểm tra theo phạm vi; có đối chiếu UI/API/DB và localStorage nếu feature có các tầng đó. F00 dùng AC hạ tầng riêng.
- Unit/integration/security/concurrency/E2E và regression phù hợp với rủi ro đều có kết quả thực tế; báo rõ mock, fixture, skip, dữ liệu, môi trường, commit và lệnh. Test tên E2E nhưng chỉ qua API không được báo là E2E trình duyệt.
- Các migration được áp dụng và xác nhận trên database riêng; không sửa/xóa database đang sử dụng. Kiểm tra checksum riêng khi cấu hình mặc định tắt validate. Mọi kiểm thử ghi hoặc cleanup phải có đích test xác minh trước.
- Có bằng chứng thực tế cho từng AC, không có blocker chưa được xử lý; ngoại lệ NON-BLOCKING phải được người dùng phê duyệt rõ ràng, giữ nguyên tiêu chí và ghi `ACCEPTED WITH EXCEPTION`. Lỗi còn lại có owner, ảnh hưởng và quyết định. Không ẩn test thất bại hoặc skip.
- Tài liệu feature, [inventory](FEATURE_ROADMAP.md), [known issues](KNOWN_ISSUES.md) được cập nhật; review và nghiệm thu do người được giao thực hiện. Các gate chất lượng dự án và per-file Sonar khác nhau; không báo project Quality Gate nếu chưa chạy.

Nguồn bổ sung: [testing and acceptance](../architecture/10-testing-and-acceptance-strategy.md). Với ETL cần batch thật và đối soát cùng grain/cutoff, không thay bằng fixture test.
