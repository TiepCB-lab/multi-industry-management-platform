# F04 — Danh mục và snapshot giá

- Trạng thái triển khai / xác minh: VERIFIED theo xác nhận người dùng ngày 03/12/2026. Snapshot qua UI bán hàng vẫn phụ thuộc F07; xác nhận này không tạo thêm bằng chứng E2E.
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
| F04-AC05 | Tạo dòng đơn, sau đó đổi tên/giá danh mục. | Dòng cũ giữ snapshot tên và giá; dòng mới dùng giá tại thời điểm thêm; số tiền chính xác. | API + PostgreSQL, UI khi dependency khả dụng | PARTIAL: API + DB pass; UI phụ thuộc F07 |
| F04-AC06 | Ngừng mặt hàng hoặc API không khả dụng. | Trạng thái hiển thị đúng; lỗi rõ ràng, không tạo dữ liệu server giả. | UI/API/DB | NOT RUN |

## Lát cắt và xác minh

Ưu tiên kiểm tra và hoàn thiện UI/API danh mục hiện có, phân quyền và xử lý lỗi; xác minh snapshot giá qua API và PostgreSQL test riêng. Đối chiếu dữ liệu cũ và mới, reload, tenant và quyền. Chỉ chạy test ghi trên database độc lập đã xác nhận. Bằng chứng và giới hạn phải ghi rõ trước khi yêu cầu người dùng nghiệm thu; không coi MockMvc hoặc test mock là E2E trình duyệt.

## Nhật ký

03/12/2026: `OrderPostgresIntegrationTest` bổ sung đổi tên/giá và kiểm tra hai dòng qua API và PostgreSQL. Sau flush/clear, lệnh `mvnw.cmd -o -B -Dtest=OrderPostgresIntegrationTest test` exit 0: 1 pass, 0 fail/error/skip trên PostgreSQL test riêng, Flyway validation bật và V1–V15 áp dụng. Lần đầu lỗi JDBC không thấy dòng chưa flush; sửa bài test và chạy lại. Giá cũ 25000, giá mới 30000, tổng 105000; tên cũ/mới khớp DB. Container test tmpfs và log tạm đã xóa. Chưa có UI bán hàng F07, không coi MockMvc là browser E2E. Sonar CLI ECONNREFUSED; Graphify lỗi interpreter. Chờ REVIEW, không tự đánh dấu VERIFIED.

02/12/2026: người dùng xác nhận toàn bộ checklist F04 đã gửi thông qua; yêu cầu phân biệt rõ nhãn và ghi chú trong form. Đã chỉnh CSS hướng dẫn trường, Node 22 `npm ci` và `npm run build` exit 0; chưa xác minh trực quan thay đổi mới. Kiểm tra SonarCloud tạm hoãn theo người dùng, CLI thiếu project; không suy ra browser snapshot bán hàng đã được kiểm chứng.

02/12/2026: bổ sung gợi ý mã theo nhóm đã chọn, tránh mã trùng trên toàn tenant và không ghi đè mã sửa tay; mẫu không rõ thì không tự đoán. Form giá nhập nghìn đồng và gửi VND, hỗ trợ đến 0,01 VND. Node 22 `npm ci`, build và `node --test tests/catalog-form.test.cjs tests/catalog-resource-pages.test.cjs tests/catalog-resource-api.test.cjs`: exit 0, 15 pass, không skip. Test logic/SSR/mock, chưa browser E2E; cần kiểm tra giao diện và giá thực tế. Sonar CLI chưa phân tích được do thiếu project; Graphify lỗi interpreter.

02/12/2026: người dùng xác nhận toàn bộ checklist UI trước đó thông qua, đồng thời yêu cầu bổ sung gợi ý nhóm theo tenant và xóa vĩnh viễn với xác nhận. Làm việc trên các thay đổi chưa commit; gợi ý lấy từ danh mục API hiện tại, cho phép nhập nhóm mới. Endpoint riêng `DELETE /catalog/items/{id}/permanent` chỉ owner; DB từ chối xóa mặt hàng được tham chiếu trong đơn hàng, giữ nguyên endpoint ngừng bán cũ. Node 22 build và 13 frontend test pass (SSR/mock). Test PostgreSQL đầu tiên phát hiện lỗi 500 khi xung đột, đã sửa và chạy lại test xóa: 1 pass, gồm tenant/role/lịch sử; không coi kết quả đó là browser E2E. Các yêu cầu UI bổ sung chờ người dùng kiểm tra. Sonar CLI thiếu project, chưa xác nhận phân tích IDE từng file. Rà soát và đề xuất bảo mật tại [known issues](../KNOWN_ISSUES.md) KI-26–28, chưa sửa bảo mật ngoài phạm vi.

Xác nhận thêm: test xóa lại pass với assertion thông báo 409. PostgreSQL test `mimp_f04_test` chạy container tmpfs cô lập và đã xóa container sau test. `docker compose up -d --build postgres backend` exit 0; health backend trả UP, PostgreSQL chính healthy. Chưa xác nhận thao tác giao diện trong browser.

02/12/2026: khởi tạo F04 theo yêu cầu; HEAD `c394836`, working tree có thay đổi và staged từ các feature trước. Chưa chỉnh source nghiệp vụ trong lần khảo sát này.

02/12/2026: xác nhận container `mimp-f02f03-postgres-20261201` dùng volume `mimp-f02f03-pgdata-20261201`, host `127.0.0.1:55441`, database `mimp_f02f03_test`, user `mimp_f02f03`; DB chính có container, volume và port riêng. Với Flyway validate bật, `mvnw.cmd -o -B '-Dtest=ManagementPostgresIntegrationTest,OrderPostgresIntegrationTest' test` exit 0: management 3 test và order 1 test, không fail/error/skip. Test qua MockMvc và PostgreSQL, không chứng minh browser E2E hay hoàn thành AC.

02/12/2026: UI danh mục giới hạn nút quản lý theo profile owner, hiển thị tối đa hai chữ số thập phân thay vì làm tròn tiền về số nguyên; API vẫn bảo vệ quyền. Node 22 `npm ci`, build và `node --test tests/catalog-resource-pages.test.cjs tests/catalog-resource-api.test.cjs`: exit 0, 13 pass, không skip; test SSR/mock, không phải browser E2E. Trên DB test đã xác nhận riêng, Flyway validate bật: `mvnw.cmd -o -B '-Dtest=ManagementPostgresIntegrationTest,FnbEndToEndAC01Test' test` exit 0, 6 pass, không skip. Kiểm thử snapshot đổi giá catalog, dòng cũ giữ giá và dòng mới nhận giá mới qua MockMvc/PostgreSQL; chưa xác minh đầy đủ tên snapshot qua luồng UI. Container DB test đã xóa theo yêu cầu sau test; volume còn giữ, DB chính không bị xóa. Sonar CLI hai file frontend báo thiếu project, thao tác IDE chưa hoàn tất; không báo Quality Gate. Graphify update lỗi interpreter KI-13. Người dùng đang kiểm tra UI; không suy ra F04 VERIFIED.
