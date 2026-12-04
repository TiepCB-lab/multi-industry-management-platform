# F06 — Chính sách giá

- Trạng thái: IMPLEMENT / VERIFY; chưa VERIFIED. Reviewer: người dùng.
- Yêu cầu: [REQ-CAT-02, REQ-CAT-03, REQ-SES-04, NFR-CONS-01](../../architecture/01-project-scope-and-requirements.md); [định giá](../../architecture/07-configuration-pricing-and-workflow-engine.md).
- Actor/ngành: owner quản lý, manager đọc theo quyền; giá thời gian cho bi-a/karaoke, giá mặt hàng cho các ngành. F04 VERIFIED; F05 còn phần UI chờ sau F10 theo quyết định người dùng.
- Hiện trạng: API/UI hỗ trợ tạo, sửa và gán policy; phiên lưu snapshot. Ngày 04/12 người dùng thay đổi yêu cầu sang giá một giờ và tính tỷ lệ theo giây thực tế. Policy cũ vẫn giữ cách tính cũ cho tới khi owner sửa và lưu; snapshot phiên đã mở không đổi. Chưa chứng minh E2E.
- Ngoài phạm vi: triển khai UI phiên/đơn hàng F07–F10, engine giờ cao điểm chưa có đặc tả chốt, thay đổi migration đã áp dụng.

## Acceptance criteria đề xuất

| ID | Điều kiện và thao tác | Kết quả quan sát được | Phương pháp | Trạng thái |
|---|---|---|---|---|
| F06-AC01 | Owner quản lý bảng giá thời gian hợp lệ. | Giá theo giờ được lưu và đọc lại, dữ liệu sai bị từ chối; bảng giá cũ được nhận diện và chuyển khi owner lưu. | UI/API/DB | PARTIAL |
| F06-AC02 | Chọn bảng giá khi mở phiên bi-a/karaoke theo quyết định người dùng 04/12. | Backend dùng policy được chọn; từ chối policy khác tenant, ngừng hoạt động hoặc sai loại. | UI/API/DB | VERIFIED theo nghiệm thu người dùng và kiểm thử PostgreSQL độc lập |
| F06-AC03 | Nhân viên/tenant khác cố quản lý bảng giá hoặc resource ngoài quyền. | Backend từ chối; UI ẩn thao tác không được phép. | UI/API security | NOT RUN |
| F06-AC04 | Bảng giá mới tính tỷ lệ theo giây; phiên cũ giữ cách tính snapshot. | 60.000 đ/giờ cho 5 phút là 5.000 đ, 30 phút là 30.000 đ; số tiền lưu hai chữ số thập phân. Snapshot block cũ vẫn tính theo quy tắc cũ. | Unit/API/DB/UI | PARTIAL: unit và API/DB pass; UI chưa kiểm tra |
| F06-AC05 | Mở phiên, thay đổi policy sau đó kết thúc phiên. | Phiên đang mở giữ snapshot cũ, phiên sau dùng policy mới; tiền lưu DB chính xác. | API/DB; UI khi F09/F10 khả dụng | NOT RUN |
| F06-AC06 | API lỗi hoặc dữ liệu nhập không hợp lệ. | UI báo rõ, không tạo dữ liệu giả hoặc làm sai dữ liệu server. | UI/API/DB | NOT RUN |

## Kế hoạch

Tái sử dụng policy/strategy và endpoint hiện có; thiết kế API owner quản lý policy và gán resource theo tenant/branch, bảo toàn giao dịch/snapshot. Kiểm tra điều kiện chính sách đang được sử dụng trước khi sửa/ngừng, không thay đổi snapshot. Test unit và PostgreSQL độc lập, Flyway validate, RBAC; Node 22 build/test; Sonar từng file và browser khi khả dụng. Ghi các giới hạn và dừng REVIEW để người dùng nghiệm thu.

## Nhật ký

04/12/2026: theo quyết định người dùng, bảng giá mới/sửa nhập giá theo giờ, không tính tròn block; backend tính theo giây, làm tròn số tiền hai chữ số thập phân. Giữ policy cũ cho đến khi owner lưu thay đổi và giữ snapshot phiên đã mở. PostgreSQL test riêng, Flyway validation: 25 test strategy/session/entertainment pass; Node 22 build, 2 test frontend pass. Chưa kiểm tra browser E2E; Sonar CLI ECONNREFUSED.

03/12/2026: người dùng yêu cầu tiếp tục tới F10 rồi nghiệm thu chung F05–F10. Đã bổ sung API tạo/sửa bảng giá thời gian cho owner, đọc theo tenant cho owner/manager, gán policy hoạt động cùng tenant vào bàn/phòng bi-a/karaoke và UI. Trên PostgreSQL độc lập tạm mimp_f06_test tại 127.0.0.1:55447, Flyway validation bật: ResourcePostgresIntegrationTest,PricingStrategyTest 21 pass, SessionPostgresIntegrationTest,ConfigurationPostgresTest 2 pass, không fail/skip. Node 22 build và 7 test catalog-resource-pages pass; chưa có browser E2E, chưa bao phủ toàn bộ AC hoặc UI lỗi. Container test tmpfs đã xóa sau xác minh. Sonar CLI trả ECONNREFUSED cho từng file đã sửa. Không coi kết quả này là nghiệm thu.

03/12/2026: người dùng yêu cầu tiếp tục F06, cho phép quay lại phần UI F05 sau F10. Làm việc trên working tree có thay đổi chưa commit từ F04/F05 và xử lý Sonar/Jackson. Chưa có bằng chứng browser F06.

03/12/2026: `mvnw.cmd -o -B -Dtest=PricingStrategyTest test` exit 0, 19 pass, 0 fail/error/skip; kiểm tra ba cách làm tròn, tối thiểu, biên thời gian và decimal. Bằng chứng trước đó `ConfigurationPostgresTest`/`SessionPostgresIntegrationTest` kiểm tra snapshot policy cũ qua MockMvc/PostgreSQL riêng; chưa chứng minh policy mới qua UI. Tại runtime hiện tại, resource tạo qua API không được gán policy và không thể mở phiên tính giờ cho đến khi có chức năng gán. Cần triển khai và kiểm thử F06, không coi unit test là hoàn tất feature.
