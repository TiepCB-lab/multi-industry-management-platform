# Hiện trạng audit

04/12: hồ sơ/tài khoản nhân viên được người dùng xác nhận VERIFIED; F13–F15 đang IMPLEMENT / VERIFY, chưa đủ điều kiện VERIFIED do đối soát KI-02 và KI-32 chưa đầy đủ. `/reports` được nối API thật; bằng chứng batch PostgreSQL riêng, test và giới hạn tại [Active Feature](ACTIVE_FEATURE.md). Không chạy ETL trên database đang sử dụng.

Ngày 04/12: theo quyết định của người dùng, F05–F10 VERIFIED sau checklist giao diện và bằng chứng kiểm thử đã ghi. F11 đang VERIFY, chờ người dùng kiểm tra UI; PostgreSQL test độc lập 5/5 pass cho ConfigurationPostgresTest, FullFsmPostgresTest và IndustryResourcePostgresTest, container test tmpfs đã xóa. Sonar CLI chưa kết nối và KI-32 còn theo dõi.

Ngày 03/12: người dùng cho phép tiếp tục [F06](features/F06-pricing-policies.md), và quay lại kiểm tra F05 phần bàn/phòng đang phục vụ sau F10. F05 chưa VERIFIED; không báo PASS mục UI chưa chạy. F06 đang AUDIT / SPECIFY / PLAN, chưa VERIFIED.

Ngày 03/12: người dùng thông qua checklist F05 trừ mục bàn/phòng đang phục vụ và Xem phiên do UI phiên/đơn hàng chưa tích hợp; backend đã có test riêng nhưng chưa thay thế UI E2E. Hộp thoại thêm chi nhánh đã ngăn đóng khi bấm ngoài, frontend build và 8 test liên quan đạt; chưa kiểm tra browser với owner. F05 chưa VERIFIED.

Ngày 03/12: F04 **VERIFIED theo xác nhận người dùng**; [F05 quản lý tài nguyên](features/F05-resource-management.md) là Active Feature, IMPLEMENT / VERIFY, chưa VERIFIED. Màn hình bàn/phòng đã ẩn thêm/sửa với staff/cashier theo quyền backend; frontend build và 16 test liên quan đạt, chưa coi SSR/mock là browser E2E. Bằng chứng F04 và dependency UI bán hàng F07 giữ nguyên giới hạn.

Ngày 03/12: đã sửa cấu hình Graphify cục bộ để không phụ thuộc đường dẫn runtime phiên bản cũ của Codex; `graphify query` và `graphify update .` chạy thành công. Đồ thị code được làm mới; giới hạn trích xuất xem báo cáo Graphify cục bộ và KI-13.

Ngày 03/12: F04 ở REVIEW, chưa VERIFIED. Test bổ sung xác nhận snapshot tên và giá cũ/mới qua MockMvc và PostgreSQL test riêng; UI bán hàng chờ F07, chưa chứng minh browser E2E. Người dùng đã thông qua checklist giao diện F04 đã gửi; Sonar từng file còn giới hạn. Xem [ACTIVE_FEATURE](ACTIVE_FEATURE.md) và [F04](features/F04-catalog-and-price-snapshot.md).

Ngày 02/12: thay `JsonNode.asText()` deprecated bằng alias tương đương `asString()` trong backend và test; không sửa migration. PostgreSQL test riêng, Flyway validation bật: 16 test configuration/session/management/auth đạt, không skip; container test đã xóa. Sonar CLI không kết nối được nên chưa xác nhận Sonar từng file, Graphify vẫn lỗi interpreter. Các thay đổi frontend đang chờ quét cloud như bên dưới.

Ngày 02/12: SonarCloud đã quét `main`, còn 6 Reliability, 0 Security và Quality Gate Failed; trong đó 1 finding V14 nghi false positive Oracle/PostgreSQL, 5 finding frontend đang xử lý trong working tree. Frontend Node 22 build và 15 test catalog/resource đạt; phân tích từng file qua CLI vẫn chưa kết nối project, chưa có kết quả quét cloud cho thay đổi mới. Hai cảnh báo phân tích Python liên quan phiên bản và phân loại test. Xem [known issues](KNOWN_ISSUES.md).

Ngày 02/12: sửa một số findings SonarCloud trong working tree; đã kiểm tra build, 19 test frontend, proxy và backend non-root trên PostgreSQL test riêng. Backend chính đã build lại, health UP. SonarCloud chưa quét lại code mới; Sonar CLI/IDE chưa xác nhận phân tích từng file, migration V14 có cảnh báo dùng quy tắc Oracle cần triage (KI-23, KI-29). Không reset database, không đổi trạng thái issue trên cloud.

## Active Feature — F02

Ngày 02/12/2026: người dùng xác nhận F03 **VERIFIED** và yêu cầu chuyển sang F04. Active feature là [F04 — danh mục và snapshot giá](features/F04-catalog-and-price-snapshot.md), đang IMPLEMENT / VERIFY, chờ người dùng kiểm tra UI; chưa VERIFIED. Bằng chứng lịch sử F03 tại [F03](features/F03-authorization-and-isolation.md) và [ACTIVE_FEATURE](ACTIVE_FEATURE.md). Các giới hạn xác minh và Sonar còn mở tại [known issues](KNOWN_ISSUES.md); quyết định VERIFIED không làm phát sinh bằng chứng mới. F01, F02 đã VERIFIED; System Admin provisioning vẫn hoãn. Lịch sử bên dưới mô tả các thời điểm trước.

## Active Feature — F01

**Trạng thái hiện tại 01/12/2026: VERIFIED**, theo quyết định người dùng hoàn thành khi checklist 11 mục đạt đủ và bằng chứng 11/11 tại [ACTIVE_FEATURE](ACTIVE_FEATURE.md). Đã chờ đủ 15 phút thực, không sửa thời hạn khóa; đăng nhập sau hạn HTTP 200 và DB reset counter. VERIFIED giới hạn vào checklist và source đã kiểm thử trong commit `110a509`/`afa6549`; F02 chưa được kích hoạt. KI-13 và KI-20 vẫn mở; không khẳng định Sonar project Quality Gate đã đạt.

Các cập nhật dưới đây là lịch sử theo thời điểm, không phải trạng thái hiện tại:

Ngày 01/12/2026: baseline F00 đã commit `b38d9847f5ee317f140db5f618856492568eb98f`; F00 VERIFIED với ngoại lệ AC07 đã được người dùng chấp thuận. F01 đã IMPLEMENT / VERIFY và dừng REVIEW, chưa VERIFIED; xem [ACTIVE_FEATURE](ACTIVE_FEATURE.md). Full backend 95 pass/1 skip trên DB test mới, frontend 53 pass; browser đã thử login/reload/logout, một số AC vẫn PARTIAL. Contract phẳng, lockout 5 lần/15 phút và lifecycle được triển khai theo quyết định người dùng. Lịch sử F00 bên dưới là trạng thái tại thời điểm ghi, không mô tả gate hiện tại.

Cập nhật kiểm chứng: AC01, AC03 và AC06 có bằng chứng bổ sung và PASS; AC02, AC04, AC05 và AC07 vẫn PARTIAL. Đã kiểm tra logout hai tab và lockout qua restart PostgreSQL test; sau chỉnh sửa theo SonarQube, 12 security/auth test pass. SonarQube chưa kiểm hết file và còn finding cần triage; F01 chưa đủ điều kiện VERIFIED. Chi tiết và giới hạn runtime xem [ACTIVE_FEATURE](ACTIVE_FEATURE.md).

Cập nhật sau cùng: cả AC01–AC07 có kết quả PASS với giới hạn phương pháp ghi tại [ACTIVE_FEATURE](ACTIVE_FEATURE.md); 13 security/auth test pass, browser đã thử inactive, lỗi proxy và dữ liệu branch sau logout/login. SonarQube chưa kiểm hết file; review/acceptance chưa hoàn tất, F01 chưa VERIFIED.

## Cập nhật F00 — 30/11/2026

Kiểm tra tiếp tục ngày 01/12: HEAD vẫn là `8eca0c4756d686889c9e65db5954e551c7003d24`, chưa có staged diff hoặc commit baseline. F00 vẫn VERIFIED với ngoại lệ AC07 đã chấp thuận; F01 chưa được kích hoạt vì phạm vi commit baseline chưa được phê duyệt. Không chạy lại test trong lần đối chiếu trạng thái này. Xem [ACTIVE_FEATURE](ACTIVE_FEATURE.md) để phân biệt bằng chứng proxy trên working tree với build/test trên bản vá lockfile tách riêng.

Ngày 01/12: người dùng phê duyệt F00 VERIFIED với AC07 `ACCEPTED WITH EXCEPTION`; ba file tạm vẫn tồn tại và cần cleanup sau. Bản lock chỉ chứa bản vá follow-redirects đã build và chạy 52 test thành công trên Node 22; npm audit báo 2 high React Router, đánh giá sơ bộ và nhiệm vụ riêng tại KI-15. Baseline chưa được commit, F01 chưa kích hoạt.

Kết quả lịch sử final verification: AC01–AC06 PASS; AC07 từng BLOCKED do lệnh dọn file tạm bị policy chặn, trước quyết định ngoại lệ ở trên. Backend 91 pass/1 skip, frontend Node 22 52 pass, data-platform 75 pass; suite Python dùng fixture/mock. Audit ngày 30/11 không phát hiện lỗ hổng; kết quả mới ngày 01/12 tại KI-15. Không thay code nghiệp vụ hoặc database hiện hữu.

Đã gỡ `/AGENTS.md` khỏi `.git/info/exclude` theo yêu cầu; `AGENTS.md` hiện untracked. Hai container PostgreSQL/backend F00, container frontend tạm và volume F00 đã được kiểm tra và cleanup theo phê duyệt; dịch vụ cũ giữ trạng thái. Phần audit bên dưới là snapshot lịch sử trước thay đổi này.

Ngày 30/11/2026; HEAD `8eca0c4`, working tree có thay đổi sẵn tại `.env.example`, `README.md`, `docker-compose.yml`, `frontend/package-lock.json`, `frontend/vite.config.ts` và `tmp/` chưa theo dõi. Kết luận áp dụng cho trạng thái này, không phải commit sạch. `AGENTS.md` được exclude cục bộ trong `.git/info/exclude`; thay đổi quy ước tại file này chỉ có hiệu lực local trừ khi nhóm chọn cách chia sẻ. Không kiểm tra nội dung `tmp/` hoặc thay đổi của người dùng để đưa vào phạm vi. Audit là khảo sát có chọn lọc theo module/luồng và tài liệu; inventory cần tiếp tục đối chiếu chi tiết từng feature khi thực hiện, không tuyên bố đã chứng minh mọi nhánh source.

## Nguồn và ranh giới

- [README](../../README.md), [architecture](../architecture/README.md), [SAD](../system-analysis-and-design/system-analysis-and-design.tex), [WBS](../project-management/WBS-2026-10-16.md), [UAT](../project-management/UAT-REPORT-WBS-7.2.md); tài liệu phân công và các snapshot Trello trong `docs/project-management/` có thể cũ, chưa kiểm tra board trực tiếp.
- Backend Spring Boot 4.1.1/Java 25, React/Vite, PostgreSQL, Python ETL; [contract](../../contracts/README.md) là tài liệu mô tả, không phải OpenAPI versioned, còn ghi Spring Boot 3 trong khi `backend/pom.xml` là 4.1.1.
- Migrations `backend/src/main/resources/db/migration/V1...V13`, V6 chứa seed; `application.properties` bật Flyway nhưng tắt validate-on-migrate. Compose cũng tắt validation. Có các test Java, frontend Node và Python; một số test PostgreSQL chỉ bật khi có biến môi trường.

## Đối chiếu luồng dữ liệu

| Khu vực | Bằng chứng | Kết luận / cần kiểm tra |
|---|---|---|
| Auth | `frontend/src/modules/auth/authApi.ts`, `session.ts`, `backend/.../identity` | Login gọi API; token, tenant và branch được lưu localStorage; cần kiểm tra timeout, quyền và đăng xuất qua server thật. |
| Tenant/catalog/resource | `frontend/src/shared/api/managementApi.ts`, `modules/catalog`, `modules/resources`, backend modules tương ứng | Có client và controller; không mặc định mọi thao tác UI ghi DB hay đúng scope. Test FE có mock. |
| POS/session | `frontend/src/modules/orders/OrdersPage.tsx`, `sessions/SessionsPage.tsx`, `shared/store/workspace.tsx`, backend order/session/payment | Màn hình dùng workspace local; cũng có API client. Cần trace từng thao tác và đối chiếu response, DB, reload, tab mới; không đồng nhất hai nguồn chỉ vì client tồn tại. |
| Nhân sự và sơ đồ | `team/TeamPage.tsx`, `resources/README.md`, `workspace.tsx` | Team và prototype floor plan dựa local; README gốc và README module mô tả khác nhau về sơ đồ đang nối, cần kiểm tra route. |
| Dashboard/báo cáo | `dashboard/DashboardPage.tsx`, `reports/ReportsPage.tsx`, analytics API và ETL | Có API và trạng thái local; dashboard đối chiếu fixture không chứng minh ETL thật hay báo cáo chính xác. |
| localStorage | `auth/session.ts`; `shared/store/workspace.tsx` | Hai state độc lập: session `mimp.auth.session.v1`; demo `mimp.workspace.demo.v1` và branch `mimp.workspace.branch`. Refresh cùng browser không chứng minh đồng bộ server hay tenant. |

## Bằng chứng kiểm tra phiên này

- Java `25.0.4.1`, Node `v24.11.1`, npm `11.6.2`; README yêu cầu Node 22 LTS, vì thế build trên Node 24 không chứng minh tương thích Node 22.
- `frontend`: `npm run build` thành công; `node --test tests/*.test.cjs` 52/52, 0 skip, có cảnh báo WebSocket `Port 24678 is already in use`. Test có mock, không phải E2E server thật.
- Docker server: `permission denied` truy cập named pipe; chưa khởi động container, migration, backend, proxy hay database riêng trong phiên. Không chạy test ghi database. Bằng chứng lịch sử README ngày 30/11 trên commit `6eac59d` V1–V12 không chứng minh V13 hoặc trạng thái hiện tại.
- `graphify query` thất bại do CLI trỏ Python runtime cũ không tồn tại; có `graphify-out/graph.json`. Audit dùng đọc source và tìm kiếm trực tiếp, không coi đồ thị là hoàn chỉnh. Không cập nhật graph vì chỉ thay tài liệu điều phối, không đổi code.
- [Regression 26/11](../architecture/10-testing-and-acceptance-strategy.md) báo 86/87 backend đạt trên DB riêng, batch thật lỗi; đó là kết quả lịch sử, không phải chạy lại. [UAT 19/11](../project-management/UAT-REPORT-WBS-7.2.md) ghi 100% nhưng không xóa được kết quả thất bại về sau. Xem [KNOWN_ISSUES](KNOWN_ISSUES.md).
# Cập nhật 03/12/2026

04/12: Giá thời gian mới tính tỷ lệ theo giây, bảng giá cũ cần owner sửa/lưu để chuyển; snapshot phiên đang mở giữ cách tính cũ. Đồng hồ hiển thị giây và F&B không có menu phiên; đã build lại backend. Chi tiết [Active Feature](ACTIVE_FEATURE.md).

04/12: F08–F10 đang IMPLEMENT / VERIFY; UI thanh toán mô phỏng, phiên bi-a/karaoke đã nối API server và đang chờ nghiệm thu. Backend test trên PostgreSQL test riêng 11 pass; chưa có browser E2E. F05–F10 chưa VERIFIED. Chi tiết [Active Feature](ACTIVE_FEATURE.md).

F07 là feature đang thực hiện theo yêu cầu người dùng: UI đơn F&B dùng server, tạo đơn và gọi món đã được nối; F08–F10 và browser E2E còn chờ. F05–F07 chưa VERIFIED, giao diện sẽ nghiệm thu chung sau F10. Xem [Active Feature](ACTIVE_FEATURE.md).

Đã xóa bộ tài liệu UI handoff dùng một lần theo yêu cầu. F06 đang triển khai, chưa VERIFIED; người dùng muốn hoàn thành code F06–F10 trước khi nghiệm thu chung F05–F10. API/UI bảng giá và gán bàn/phòng đã được bổ sung; kiểm thử bước đầu và giới hạn tại [Active Feature](ACTIVE_FEATURE.md). Đã bổ sung API danh sách đơn theo chi nhánh và thay prototype đơn hàng cục bộ bằng trang chỉ đọc server; route đơn hàng/phiên vẫn chưa tích hợp, thao tác nghiệp vụ cần hoàn thành ở F07–F10.
