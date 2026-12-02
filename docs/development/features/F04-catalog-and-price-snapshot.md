# F04 — Danh mục và snapshot giá

- Trạng thái triển khai / xác minh: có triển khai một phần / AUDIT, chưa VERIFIED.
- Nguồn: [REQ-CAT-01–03, REQ-ORD-03, NFR-CONS-01](../../architecture/01-project-scope-and-requirements.md); [roadmap](../FEATURE_ROADMAP.md).
- Actor/ngành: owner quản lý danh mục; manager, thu ngân và nhân viên đọc theo quyền backend hiện hành; F&B, bi-a, karaoke. Reviewer: người dùng. F02 và F03 VERIFIED theo xác nhận người dùng.
- Phạm vi: danh mục sản phẩm/dịch vụ theo tenant; giá chuẩn, đơn vị, nhóm và trạng thái; lưu tên và giá tại thời điểm thêm dòng đơn, bảo toàn sau thay đổi. Chính sách giá theo giờ thuộc F06; UI bán hàng và vận hành F&B thuộc F07; không mở rộng các feature này.

## Khảo sát ban đầu

- UI [CatalogPage](../../../frontend/src/modules/catalog/CatalogPage.tsx) dùng API thật và cache theo tenant; hiện hiển thị nút thêm/sửa cho mọi vai trò dù backend chỉ cho owner thay đổi. Cần kiểm tra và xử lý đúng quyền trong F04.
- [CatalogController](../../../backend/src/main/java/com/multiindustry/platform/modules/catalog/web/CatalogController.java) cho các vai trò vận hành đọc, chỉ owner tạo/sửa/ngừng; service truy vấn theo tenant. Giá dùng BigDecimal; request giới hạn 13 chữ số nguyên và 2 thập phân. Đây là bằng chứng mã, chưa phải nghiệm thu.
- [OrderItem](../../../backend/src/main/java/com/multiindustry/platform/modules/order/domain/OrderItem.java) có snapshot tên, mã, giá và tổng; test hiện hữu kiểm tra một số trường hợp. Cần chạy, đối chiếu PostgreSQL và kiểm tra trước/sau đổi giá; tên test E2E không đồng nghĩa E2E trình duyệt.
- [App](../../../frontend/src/app/App.tsx) để `/orders` ở trạng thái chờ tích hợp; không thể kiểm tra end-to-end snapshot qua UI bán hàng cho tới khi dependency này được giải quyết. KI-03 liên quan dữ liệu workspace demo.
- Graphify query lỗi interpreter Python không tồn tại (KI-13); phải đánh giá bằng source/caller/test, không coi graph đã kiểm tra thành công. Working tree nhiều thay đổi F01–F03 chưa commit, cần giữ nguyên.

## Acceptance criteria đề xuất

| ID | Điều kiện và thao tác | Kết quả quan sát được | Phương pháp | Trạng thái |
|---|---|---|---|---|
| F04-AC01 | Owner tạo sản phẩm và dịch vụ với thông tin hợp lệ. | Danh mục hiển thị đúng thuộc tenant; dữ liệu còn sau reload. | UI → API → PostgreSQL riêng | NOT RUN |
| F04-AC02 | Owner sửa thông tin, giá, trạng thái mặt hàng. | UI và DB thống nhất, còn sau reload. | UI → API → PostgreSQL riêng | NOT RUN |
| F04-AC03 | Gửi dữ liệu thiếu, mã trùng, giá âm hoặc sai độ chính xác. | Server từ chối; UI giải thích; không tạo dữ liệu giả. | UI/API/DB | NOT RUN |
| F04-AC04 | Manager/nhân viên đọc hoặc cố thay đổi; tenant khác thay ID. | Đọc theo quyền; thao tác trái quyền hoặc khác tenant bị từ chối. | UI + API security trên DB riêng | NOT RUN |
| F04-AC05 | Tạo dòng đơn, sau đó đổi tên/giá danh mục. | Dòng cũ giữ snapshot tên và giá; dòng mới dùng giá tại thời điểm thêm; số tiền chính xác. | API + PostgreSQL, UI khi dependency khả dụng | NOT RUN |
| F04-AC06 | Ngừng mặt hàng hoặc API không khả dụng. | Trạng thái hiển thị đúng; lỗi rõ ràng, không tạo dữ liệu server giả. | UI/API/DB | NOT RUN |

## Lát cắt và xác minh

Ưu tiên kiểm tra và hoàn thiện UI/API danh mục hiện có, phân quyền và xử lý lỗi; xác minh snapshot giá qua API và PostgreSQL test riêng. Đối chiếu dữ liệu cũ và mới, reload, tenant và quyền. Chỉ chạy test ghi trên database độc lập đã xác nhận. Bằng chứng và giới hạn phải ghi rõ trước khi yêu cầu người dùng nghiệm thu; không coi MockMvc hoặc test mock là E2E trình duyệt.

## Nhật ký

02/12/2026: khởi tạo F04 theo yêu cầu; HEAD `c394836`, working tree có thay đổi và staged từ các feature trước. Chưa chỉnh source nghiệp vụ trong lần khảo sát này.

02/12/2026: xác nhận container `mimp-f02f03-postgres-20261201` dùng volume `mimp-f02f03-pgdata-20261201`, host `127.0.0.1:55441`, database `mimp_f02f03_test`, user `mimp_f02f03`; DB chính có container, volume và port riêng. Với Flyway validate bật, `mvnw.cmd -o -B '-Dtest=ManagementPostgresIntegrationTest,OrderPostgresIntegrationTest' test` exit 0: management 3 test và order 1 test, không fail/error/skip. Test qua MockMvc và PostgreSQL, không chứng minh browser E2E hay hoàn thành AC.
