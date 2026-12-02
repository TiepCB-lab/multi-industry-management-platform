# F04 — Danh mục và snapshot giá

Ngày 02/12: tiếp tục xử lý findings SonarCloud theo yêu cầu. Working tree cập nhật Docker frontend/backend chạy non-root, frontend dùng lockfile và bỏ lifecycle scripts khi cài, script proxy dùng Node/Vite trực tiếp và xử lý Promise; điều chỉnh accessibility và kiểm tra email tại hai màn hình cũ. Node 22 build và 19 test frontend liên quan đạt; proxy thật trả login 200, health UP, API trực tiếp/proxy đều 401 khi chưa xác thực. Backend non-root chạy trên PostgreSQL test riêng với Flyway validation, V1–V15 thành công; tài nguyên test đã xóa. Backend chính đã build lại theo yêu cầu và health UP. SonarCloud chưa quét source mới; Sonar CLI chưa kết nối project và IDE chưa xác nhận từng file, xem KI-23, KI-29. Không kết luận Quality Gate đã đạt. F04 vẫn chờ làm rõ nghiệm thu snapshot UI phụ thuộc F07.

Ngày 02/12: người dùng xác nhận đã thông qua toàn bộ checklist F04 đã gửi và yêu cầu chỉnh phân biệt nhãn với ghi chú trên form. Đã điều chỉnh CSS hướng dẫn trường, Node 22 build pass; chưa xác minh trực quan thay đổi mới. Yêu cầu xem SonarCloud tạm hoãn theo người dùng; Sonar CLI chưa kết nối project. Bằng chứng snapshot qua UI bán hàng còn phụ thuộc F07 như bên dưới, không suy ra đã kiểm thử phần đó từ checklist UI.

Ngày 02/12: theo yêu cầu, form danh mục gợi ý mã tiếp theo theo mẫu phổ biến của nhóm và mã toàn tenant; chỉ gợi ý khi mẫu rõ ràng, không ghi đè mã người dùng đã sửa hoặc mã của mặt hàng đang sửa. Giá nhập theo nghìn đồng, hiển thị quy đổi VND, cho phép tới 5 chữ số thập phân ở đơn vị nghìn (tương ứng 0,01 VND); API vẫn nhận VND. Node 22 build và 15 test frontend đạt, gồm kiểm tra mã trùng, nhóm mới, mẫu không rõ và quy đổi giá biên; test logic/SSR, chưa E2E browser. Sonar CLI thiếu project, Graphify lỗi interpreter; cần người dùng kiểm tra UI trước khi nghiệm thu F04.

Ngày 02/12: người dùng thông qua toàn bộ checklist UI đã gửi, sau đó yêu cầu bổ sung gợi ý nhóm của tenant và xóa vĩnh viễn có xác nhận. Đang thực hiện/kiểm tra các yêu cầu bổ sung; xác nhận checklist trước không đồng nghĩa nghiệm thu tính năng mới hoặc F04 VERIFIED. API xóa cũ vẫn là ngừng bán; API xóa vĩnh viễn chỉ cho owner và từ chối mặt hàng có lịch sử đơn. Rà soát bảo mật có các rủi ro KI-26–28; người dùng chỉ yêu cầu đề xuất sửa, chưa áp dụng thay đổi bảo mật.

Ngày 02/12: các thay đổi bổ sung đã build, frontend Node 22: 13 test đạt; test xóa độc lập trên PostgreSQL: owner xóa mặt hàng chưa có đơn, staff bị 403, owner tenant khác 404, mặt hàng có đơn trả 409 kèm thông báo và giữ snapshot. Test ban đầu phát hiện 500, đã sửa và test lại đạt. Đã chạy `docker compose up -d --build postgres backend`, backend health UP, PostgreSQL chính healthy. Container PostgreSQL test F04 dùng tmpfs đã xóa sau xác minh; không xóa DB chính. UI xác nhận và gợi ý nhóm chưa được kiểm tra browser, chờ người dùng. Sonar CLI thiếu project, chưa xác nhận IDE; Graphify vẫn lỗi interpreter. F04 chưa VERIFIED.

Ngày 02/12/2026: người dùng xác nhận **F03 VERIFIED** và yêu cầu chuyển sang F04. Trạng thái F04: **AUDIT / SPECIFY / PLAN**, chưa VERIFIED; chi tiết yêu cầu, phạm vi và bằng chứng tại [F04](features/F04-catalog-and-price-snapshot.md). F02 và F03 là dependency đã được người dùng xác nhận. F03 VERIFIED theo quyết định người dùng, không có nghĩa các giới hạn Sonar hoặc mọi tổ hợp endpoint đều đã được kiểm chứng; theo dõi [known issues](KNOWN_ISSUES.md).

Ngày 02/12: F04 đang IMPLEMENT / VERIFY, chờ người dùng kiểm tra UI. Danh mục ẩn thao tác thêm/sửa khi profile không có quyền owner và hiển thị đúng giá có tối đa hai chữ số thập phân; backend vẫn là nơi thực thi phân quyền. Node 22 build đạt, 13 test frontend đạt (SSR/mock và API client mock). `ManagementPostgresIntegrationTest,FnbEndToEndAC01Test`: 6 test đạt trên PostgreSQL test riêng, không skip; có kiểm tra snapshot giá cũ và giá mới qua MockMvc/DB, không phải browser E2E. `/orders` vẫn chờ tích hợp F07, do đó chưa thể nghiệm thu snapshot qua UI bán hàng. Sonar CLI thiếu project, chưa xác nhận IDE cho hai file; Graphify lỗi interpreter KI-13. F04 chưa VERIFIED.

Đã xóa container test `mimp-f02f03-postgres-20261201` theo yêu cầu sau khi xác nhận ID và volume; volume test được giữ. Backend và PostgreSQL chính vẫn chạy.

Baseline 02/12: trên PostgreSQL test `127.0.0.1:55441/mimp_f02f03_test` và volume riêng đã kiểm tra khác DB chính, Flyway validate bật, `mvnw.cmd -o -B '-Dtest=ManagementPostgresIntegrationTest,OrderPostgresIntegrationTest' test` exit 0: 4 test pass, 0 fail/error/skip. Đây là test MockMvc/PostgreSQL, chưa phải browser E2E hay nghiệm thu từng AC.

## Lịch sử F03 và F02

Các trạng thái bên dưới phản ánh thời điểm ghi, không thay thế quyết định F03 VERIFIED ở trên.

### F03 — RBAC, cách ly và tài khoản nhân viên

Ngày 02/12/2026: người dùng xác nhận F02 **VERIFIED** và yêu cầu tiếp tục F03, bao gồm owner tạo và quản lý tài khoản trong tenant. KI-24 đã được sửa trong working tree nhưng chưa hoàn tất xác minh end-to-end. F03 đang IMPLEMENT / VERIFY, chưa được người dùng nghiệm thu; quản lý nhân sự đầy đủ F16 và System Admin provisioning vẫn ngoài phạm vi.

Ngày 02/12: chỉnh biểu mẫu reset theo yêu cầu: tên tài khoản là thông tin tĩnh, nút đặt lại dùng màu chính; giữ metadata nhận diện tài khoản cho password manager, nhưng chưa xác minh popup Chrome. Browser test xác nhận cách hiển thị; Node 22 build và 2 test frontend pass. Sonar CLI không có project (KI-23); Graphify lỗi runtime (KI-13).

Ngày 02/12: người dùng báo sau khi owner đặt lại mật khẩu, phiên manager bị ngắt đúng mong đợi; thay đổi chi nhánh có hiệu lực sau khoảng 5–10 giây, được người dùng chấp nhận. Biểu mẫu reset đã bổ sung tên đăng nhập mục tiêu chỉ đọc và metadata autocomplete, để owner nhận biết tài khoản và hỗ trợ password manager nhận diện; Node 22 build và 2 test frontend pass. Chưa xác nhận popup Chrome trên máy người dùng sau thay đổi; trình duyệt quyết định hành vi lưu mật khẩu. Sonar CLI vẫn thiếu project, chưa xác nhận Sonar IDE từng file (KI-23). Không suy ra toàn bộ F03 VERIFIED.

Ngày 02/12: theo yêu cầu người dùng, `docker compose up -d --build postgres backend` exit 0 và V15 áp dụng thành công vào PostgreSQL chính `mimp_db`/volume `multi-industry-management-platform_pgdata`. Sau kiểm tra tên không trùng, đã thêm ba tenant/branch/owner test phân biệt theo ngành vào database chính; cả ba đăng nhập thành công qua frontend proxy `localhost:5173` và gọi được API staff. Container F01 và F01 regression đã hoàn tất được xóa theo yêu cầu, giữ lại các volume; container PostgreSQL test F02/F03 còn phục vụ xác minh. Backend healthy trong Docker và IPv6 localhost; kết nối trực tiếp IPv4 `127.0.0.1:8080` timeout, trong khi proxy frontend hoạt động, cần điều tra host networking nếu cần IPv4 trực tiếp. Không coi triển khai này là F03 VERIFIED.

Ngày 02/12: KI-25 bổ sung trong working tree: owner quản lý role/membership/status và reset mật khẩu staff/manager trong tenant; người dùng tự đổi mật khẩu có xác minh mật khẩu hiện tại. Backend kiểm tra quyền/tenant, hash BCrypt và dùng `auth_version` để vô hiệu hóa mọi JWT cũ khi đổi/reset mật khẩu hoặc ngừng tài khoản, kể cả sau bật lại. V15 đã áp dụng và validate thành công chỉ trên DB test `mimp_f02f03_test`/55441. `mvnw -o -B -Dtest=AuthenticationLifecyclePostgresTest,ManagementPostgresIntegrationTest,SecurityAccessTest test`: exit 0, 21 test, 0 lỗi/skip; có kiểm tra khác tenant, role, thu hồi branch, password/JWT và ngừng/bật tài khoản. Node 22 build và 6 test frontend pass. Browser test `15176` → backend `18083` → DB test: đã kiểm tra hiển thị biểu mẫu quản lý tài khoản và đổi mật khẩu, chưa kiểm tra thao tác gửi toàn bộ trên browser. Mật khẩu nhập tạm qua form để gửi API; không lưu trong localStorage hoặc React Query. CLI Sonar thiếu project, chưa hoàn tất Sonar IDE (KI-23); Graphify lỗi runtime KI-13. Backend test cũ 18082 đã dừng do không thực thi version mới. Chưa nghiệm thu F03.

Ngày 02/12: theo yêu cầu sửa KI-24 trong working tree: request có `X-Branch-Id` sai định dạng hoặc ngoài membership hiện tại bị từ chối 403; không tự thay bằng branch khác. Frontend không gửi header branch cho `/auth/me` và `/auth/logout` để khôi phục phiên và đăng xuất sau thu hồi quyền. Kiểm thử PostgreSQL riêng `mimp_f02f03_test`/55441, profile default, Flyway validation bật: 30 test security/auth/management/resource pass; dashboard security regression 1/1 pass; Node 22 build và 4 test auth frontend pass. Cần kiểm thử browser end-to-end và SonarQube IDE trước khi đóng KI-24; CLI thiếu project (KI-23). KI-25 vẫn BLOCKING cho F03. Các lần test với mock hoặc MockMvc không chứng minh E2E browser.

Ngày 02/12: review các mục phân quyền còn lại theo yêu cầu. Chạy `mvnw -o -B -Dtest=AuthenticationLifecyclePostgresTest,ManagementPostgresIntegrationTest test` với PostgreSQL test `127.0.0.1:55441/mimp_f02f03_test`, profile default, Flyway validation bật: exit 0, 12 test pass, 0 fail/error/skip. Test xác nhận staff bị từ chối tạo branch; owner tenant khác không đọc/sửa branch hoặc đọc/sửa catalog item qua ID; tài nguyên branch ngoài quyền bị từ chối; branch inactive không còn trong profile/JWT và API resources từ chối; profile JWT cũ phản ánh role hiện tại và tài khoản inactive bị từ chối. Thu hồi membership mới xác minh `/auth/me`, chưa chứng minh mọi API; role đổi mới kiểm tra profile. Header sai vẫn fallback KI-24; chưa có UI/API đổi hoặc đặt lại mật khẩu, sửa role/membership hay vô hiệu hóa tài khoản KI-25. Chưa đủ điều kiện chốt F03 hay chuyển F04.

Ngày 02/12: người dùng đã nghiệm thu logic tạo và sử dụng tài khoản, chưa xác nhận toàn bộ F03. Theo yêu cầu, hướng dẫn mật khẩu rút gọn, vẫn kiểm tra giới hạn trước khi gửi và hiển thị lỗi dễ hiểu; mục Nhân viên trong menu và tìm kiếm chỉ hiện cho owner. Browser môi trường test `15175` xác nhận owner thấy mục và hướng dẫn, mật khẩu quá dài báo lỗi; staff không thấy mục. Manager được kiểm tra bằng frontend test SSR. Node 22 build và hai test frontend liên quan pass. Sonar CLI không có project, chưa phân tích được các file thay đổi qua CLI; KI-23 tiếp tục mở. Graphify update vẫn lỗi interpreter cũ KI-13.

Ngày 02/12: thêm API owner tạo/liệt kê tài khoản manager hoặc staff với branch active cùng tenant, BCrypt, không trả mật khẩu; UI `/team` dùng API thật. Test PostgreSQL riêng `127.0.0.1:55441/mimp_f02f03_test`, Flyway validation bật, profile default: `mvnw -o -B -Dtest=AuthenticationLifecyclePostgresTest#ownerCreatesScopedStaffAccountsAndOthersCannot test` exit 0, 1 test, 0 fail/skip; kiểm tra owner, staff, manager, username trùng, role cấm và branch tenant khác. Browser test frontend `15175` qua backend `18082` và DB test `55441`: owner tạo staff, danh sách hiển thị, staff đăng nhập và không vào được quản lý tài khoản; DB xác nhận role, membership và hash BCrypt. Node 22 build và 10 test liên quan pass; riêng `staff-accounts-page.test.cjs` chạy Node 24 pass, SSR/mock. Chưa xác minh browser tạo manager hoặc tất cả các role/endpoint. Staff hiện thấy ID branch rút gọn (KI-21); chưa có đổi/reset mật khẩu hoặc vô hiệu hóa tài khoản từ UI/API mới (KI-25). CLI Sonar thiếu project, chưa xác minh từng file trong IDE (KI-23); Graphify interpreter lỗi KI-13. Test backend/frontend riêng còn chạy, không thay dịch vụ hiện hữu.

## Lịch sử F02

**Giai đoạn:** IMPLEMENT / VERIFY một phần — chưa sẵn sàng REVIEW hoặc VERIFIED. Người dùng yêu cầu tiếp tục F02/F03, lập checklist để nghiệm thu và đã quyết định ba quy tắc bên dưới; checklist chưa được nghiệm thu. Baseline `4adc3a0`, source đang kiểm thử có thay đổi chưa commit; F01 VERIFIED theo checklist 11/11, [bằng chứng F01](features/F01-authentication-and-session.md). [F00](features/F00-environment-runtime-baseline.md) VERIFIED với ngoại lệ đã duyệt.

## Phiên 01/12/2026 — tiến độ và checklist dự thảo

Ngày 02/12, kiểm tra theo yêu cầu: `AuthenticationLifecyclePostgresTest#changingBranchIdDoesNotGrantResourceAccess+foreignTenantBranchMembershipDoesNotGrantAccess+disabledBranchIsRemovedFromCurrentAndNewSessions` chạy trên PostgreSQL test `127.0.0.1:55441/mimp_f02f03_test`, profile default, 3 test pass, không skip. API resources từ chối ID ngoài membership; header `X-Branch-Id` không hợp lệ vẫn fallback ngầm sang branch đầu tiên được cấp, rủi ro thao tác sai phạm vi xem KI-24; chưa chứng minh mọi endpoint. Node 22.23.5: frontend build và 10 test tập trung pass (session, identity, resources/catalog); test lỗi API và localStorage dùng mock/SSR, không thay E2E. UI sửa thông báo trong quản lý branch và nhãn bàn/phòng theo allowed-type; chưa kiểm tra tương tác browser sau thay đổi. Sonar CLI không có project; IDE chưa hoàn tất phân tích từng file, KI-23 vẫn mở. Graphify query/update lỗi interpreter cũ KI-13. SonarQube chặn một lần trả output backend do phát hiện khả năng chứa secret; chỉ đọc thống kê và tên test từ XML, không trích log thô. Không đánh dấu VERIFIED.

Ngày 02/12: đã xử lý các finding SonarQube của `frontend/src/index.css` bằng cách cải thiện tương phản và gộp selector trùng, giữ ý định responsive; phân tích lại trong SonarQube for IDE cho thấy không còn issue trong phạm vi file đã phân tích. Problems vẫn báo `Unknown at rule @theme` từ CSS language service; đây là cú pháp Tailwind được build xử lý, không phải finding SonarQube. Frontend Node 22 build thành công và 53 test pass; đã kiểm tra trình duyệt trên database test riêng. Không kết luận project Quality Gate.

Tiếp tục: thay tên dự phòng của doanh nghiệp/chi nhánh trong lúc tải bằng khung chờ; khi lỗi API vẫn báo lỗi, không lưu tên mẫu. Browser reload trên môi trường test xác nhận khung chờ rồi tên thật; Node 22 build và 53 test đạt. SonarQube for IDE đã kiểm tra layout, test và CSS; stylesheet chung vẫn có cảnh báo selector trùng cần phân loại.

Tiếp tục: thanh làm việc hiển thị nổi bật chi nhánh hiện tại; owner có danh sách server để chọn, sửa, thêm và thay đổi trạng thái chi nhánh. Browser trên frontend `15175` → backend `18082` → PostgreSQL test `55441`: đổi tên `UI-ACCEPT-1201`, chọn, reload; ngừng chi nhánh đang chọn chuyển sang branch còn quyền kèm thông báo, sau đó bật lại. SonarQube for IDE đã phân tích các file giao diện liên quan, xử lý finding mới trong component quản lý; CSS chung vẫn có cảnh báo selector lặp cần phân loại. F02/F03 chưa VERIFIED.

Tiếp tục: giao diện owner có form thêm chi nhánh dùng API thật, sau tạo lấy lại profile và chọn branch; nếu cập nhật profile lỗi, cho thử lại mà không tạo trùng. Browser trên `15175` → backend `18082` → PostgreSQL test `55441`: tạo `UI-ACCEPT-1201`, tự chọn và giữ sau reload; mã trùng có thông báo; manager không thấy nút. DB xác nhận membership của owner. Frontend Node 22.23.5: build và 53/53 test đạt. SonarQube for IDE đã phân tích ba file frontend liên quan; ba finding mới trên form đã được xử lý, vẫn có finding Java cũ trong panel tổng hợp. Kiểm tra bytecode JAR container backend `8080` cho thấy phương thức tạo branch có bước thêm membership của owner; chưa kiểm thử ghi trên database người dùng. Không tự thay thế dịch vụ hoặc sửa dữ liệu của người dùng.

- PostgreSQL test riêng `mimp-f02f03-postgres-20261201`, volume `mimp-f02f03-pgdata-20261201`, `127.0.0.1:55441`, DB `mimp_f02f03_test`; Spring profile mặc định, Flyway validate bật; không dùng database hiện hữu. Backend test chạy port 18082, frontend test 15175. Đây là tài nguyên test đang để lại, không tự cleanup dữ liệu.
- Working tree từ `4adc3a0`: thay đổi F03 giới hạn danh sách branch theo tenant và trạng thái hoạt động, nạp quyền hiện tại trong session; không tự sửa dữ liệu cũ. `mvnw -o -B '-Dtest=AuthServiceTest,SecurityAccessTest,AuthenticationLifecyclePostgresTest,ManagementApiTest,ManagementPostgresIntegrationTest' test`: 22 test, 0 fail/error/skip. Sau khi bổ sung assertion API tài nguyên, chạy lại riêng `AuthenticationLifecyclePostgresTest`: exit 0, 7/7. Flyway validate V1–V14 trên DB test.
- Browser → frontend → API → PostgreSQL test: owner A thấy F23 Tenant A, F23 A1 và A2; chọn A2, reload, sau tải lại vẫn A2; logout về login. Chưa chứng minh tất cả trường hợp AC01/02/06. API tạo branch test `8c29f2fc-695c-4734-8694-08d188690766`, đọc lại đúng; mã trùng HTTP 409, body thiếu HTTP 400; owner chưa tự được gán branch mới. Baseline API role: owner khác tenant 404, manager ngoài membership 404, staff gọi API quản trị branch 403.
- Sau quyết định của người dùng: owner tạo branch test `059de481-abeb-454d-8cda-1003286d9318`, `/auth/me` trả branch mới; PostgreSQL integration test xác minh membership. Browser chọn A2, vô hiệu hóa A2 qua API test, reload: tự chuyển A1 và hiện thông báo; sau test bật lại A2. Chưa chứng minh chuyển khi không reload hoặc không còn branch bằng browser. Backend nhận `ENTERTAINMENT` để đọc, không đổi dữ liệu, không cho tạo tenant mới với ngành mơ hồ; owner UI báo cần phân loại, policy tài nguyên từ chối ngành legacy. PostgreSQL test legacy 2/2 pass bao gồm management regression.
- Kiểm tra bổ sung `ManagementPostgresIntegrationTest`: exit 0, 3/3 sau khi thêm ba ngành hợp lệ F&B, bi-a, karaoke và đối chiếu industry trả về; đây là kiểm tra API/DB, không phải E2E đủ cho từng ngành.
- Frontend: `node:22-alpine` v22.23.5, mount source chỉ đọc và tmpfs `/work` riêng; `npm ci --no-audit --no-fund`, `npm run build`, `node --test tests/*.test.cjs`: exit 0, 53 pass, 0 fail/skip. Vite test cảnh báo WebSocket 24678 đang dùng nhưng test hoàn tất. Browser owner legacy hiển thị cảnh báo cần phân loại; chưa kiểm tra tất cả vai trò legacy.
- Regression PostgreSQL `mvnw -o -B '-Dtest=ManagementServiceTest,ManagementPostgresIntegrationTest,ResourcePostgresIntegrationTest,OrderPostgresIntegrationTest,PaymentPostgresIntegrationTest,SessionPostgresIntegrationTest,ManagementDashboardPostgresTest' test`: exit 0, 16 pass và 1 skip; skip do chưa đặt `MIMP_DASHBOARD_ETL_CONTAINER`, không coi ETL đã xác minh. Phạm vi test không chứng minh tất cả endpoint/role F03.
- Bằng chứng F03 có giới hạn và checklist dự thảo: [F03](features/F03-authorization-and-isolation.md). Chưa kiểm chứng toàn bộ endpoint/tổ hợp role, chưa VERIFIED. F03 đang có thay đổi liên quan do yêu cầu người dùng nhưng F02 vẫn là active feature.
- SonarQube for IDE đã chạy cho `AuthenticatedSessionService.java`, `JwtTokenProvider.java`, `UserRepository.java`; không suy ra project Quality Gate, còn cần hoàn tất và phân loại findings cho các file code còn lại. CLI báo thiếu project, MCP phân tích không có trong phiên; cửa sổ IDE bị thu nhỏ trong lúc có tương tác người dùng. Lệnh `graphify update .` exit 1 do runtime Python cũ (KI-13). Một lần đọc log test bị SonarQube chặn do phát hiện secret; không trích log thô (KI-14).
- `mvnw -o -B -DskipTests package` tại checkout exit 1 vì JAR trong `target` đang được tiến trình Java có trước giữ tại port 18081; không dừng tiến trình đó. Sao chép `pom.xml`, Maven wrapper và `src` vào `backend/target/f02-package-work`, chạy cùng lệnh tại đó exit 0, tạo JAR Spring Boot riêng 62.945.922 byte. JAR checkout bị giữ chưa repackage, không dùng làm artifact triển khai; backend kiểm thử chạy bằng `spring-boot:run` với classes hiện tại.

### Checklist F02 cho người nghiệm thu — dự thảo, 0 mục đã được người dùng xác nhận

- [ ] Đăng nhập owner và thấy đúng doanh nghiệp cùng các chi nhánh được cấp.
- [ ] Đổi giữa hai chi nhánh và kiểm tra đúng tên, đúng dữ liệu tương ứng.
- [ ] Reload trang và xác nhận chi nhánh hợp lệ vẫn được chọn.
- [ ] Chọn hoặc gửi ID chi nhánh ngoài quyền không cấp quyền truy cập.
- [ ] Owner tạo chi nhánh hợp lệ, đọc lại và đối chiếu database test.
- [ ] Sửa chi nhánh và xác nhận dữ liệu sau reload hoặc đọc lại.
- [ ] Mã chi nhánh trùng và thông tin bắt buộc thiếu đều bị từ chối.
- [ ] Owner, manager và nhân viên chỉ xem hoặc quản trị theo vai trò và phạm vi đã thống nhất.
- [ ] Thử ba ngành hợp lệ và tình huống dữ liệu legacy theo quyết định được duyệt.
- [ ] Thu hồi quyền/vô hiệu hóa chi nhánh đang chọn: UI và API xử lý an toàn theo quyết định được duyệt.
- [ ] API lỗi hoặc localStorage cũ không tạo dữ liệu server giả; hiển thị lỗi phù hợp.

Checklist là hướng dẫn dự thảo bao phủ AC hiện hành, không phải kết quả PASS. AC01–AC06 mới có bằng chứng từng phần; chưa yêu cầu người dùng nghiệm thu đến khi phần thực hiện và kiểm thử còn lại hoàn thành.

- Requirement: [REQ-TEN-01, REQ-TEN-02](../architecture/01-project-scope-and-requirements.md); REQ-TEN-03, REQ-SEC-03 liên quan F03. Tenant dùng shared database và discriminator `tenant_id`; một tenant có một hoặc nhiều branch.
- Actor/ngành: owner, manager, nhân viên theo quyền; F&B, bi-a, karaoke. Owner/reviewer cụ thể chưa phân công. Dependency: F01; các kiểm tra bảo vệ phạm vi liên quan F03 không chứng minh toàn hệ thống.
- **Ranh giới:** ưu tiên tenant/branch đã tồn tại và chọn branch trong phiên. System Admin tạo tenant, branch đầu tiên và owner/onboarding tiếp tục hoãn đến sau order theo bàn, thanh toán, doanh thu và báo cáo, theo quyết định trước. Không mở rộng sang provisioning, POS, payment hoặc ETL. Mọi test ghi phải dùng DB riêng sau xác minh host/port/container/volume/JDBC/profile.

## AUDIT — hiện trạng và bằng chứng

| Tầng | Hiện trạng | Xác minh và giới hạn |
|---|---|---|
| Backend | `backend/src/main/java/com/multiindustry/platform/modules/tenant/`: owner đọc tenant của mình; owner/manager đọc branch; owner tạo/sửa branch. Tenant admin API tồn tại nhưng provisioning ngoài phạm vi. | Đọc source; chưa chứng minh UI → API → DB hoàn chỉnh. |
| Database | `backend/src/main/resources/db/migration/V1__init_tenant_and_identity.sql`: FK branch → tenant, unique `(tenant_id, code)`; `user_branches` gắn user và branch. | Constraint tồn tại; chưa chạy riêng F02. |
| Frontend | `frontend/src/app/WorkspaceLayout.tsx` đọc profile/tenant/branches; dropdown dùng `session.branchIds`, tên từ API. `frontend/src/modules/auth/session.ts` lưu `activeBranchId`. | F01 đã kiểm happy path một branch; chưa kiểm đổi giữa nhiều branch qua UI/DB. Staff/cashier không gọi danh sách branch theo điều kiện hiện tại, có thể thấy tên dự phòng. |
| localStorage | Session `mimp.auth.session.v1` và workspace mẫu `frontend/src/shared/store/workspace.tsx` có branch state riêng. | Có nguy cơ trạng thái giữa các màn hình mẫu và server không nhất quán; [KI-03](KNOWN_ISSUES.md). |
| Test | `ManagementApiTest`, `ManagementPostgresIntegrationTest`, `frontend/tests/workspace-identity.test.cjs`. | MVC và FE có mock; test PostgreSQL tồn tại; regression F01 là lịch sử, không thay E2E F02. |
| Dữ liệu ngành | `IndustryType.java` chứa FNB_RESTAURANT, ENTERTAINMENT_BILLIARDS, ENTERTAINMENT_KARAOKE; V13 chỉ chuyển FNB. Seed legacy ENTERTAINMENT không thuộc enum. | [KI-19](KNOWN_ISSUES.md): lỗi có thể xảy ra khi đọc tenant legacy; không tự gán ngành hoặc sửa migration đã áp dụng. |

Graphify query `tenant branch management tenant context` exit 1 do CLI trỏ Python không tồn tại; [KI-13](KNOWN_ISSUES.md). Source và test được đối chiếu trực tiếp; graph chưa refresh. Một lần đọc có thể chứa thông tin nhạy cảm đã bị SonarQube chặn và không được trích xuất.

## SPECIFY — Acceptance Criteria đề xuất

Các tiêu chí đề xuất ban đầu chưa được duyệt riêng; bằng chứng chạy một phần ở cập nhật phiên phía trên. Các tiêu chí này không thay thế F03:

| ID | Điều kiện / thao tác | Kết quả quan sát được | Phương pháp / trạng thái |
|---|---|---|---|
| F02-AC01 | Đăng nhập owner thuộc tenant test hợp lệ có ít nhất hai branch được cấp. | UI hiển thị đúng tenant và các branch được cấp; tên/ID khớp API và DB. | Browser → API → PostgreSQL riêng; NOT_RUN |
| F02-AC02 | Chọn branch được cấp, điều hướng và reload; thử ID ngoài danh sách. | Branch hợp lệ duy trì nhất quán theo phiên; branch không được cấp không tạo quyền truy cập. | Browser, storage, API, DB; NOT_RUN |
| F02-AC03 | Owner tạo/sửa branch của tenant mình; thử code trùng và dữ liệu thiếu. | Lưu và đọc lại đúng; trùng code hoặc payload sai bị từ chối; không ảnh hưởng tenant khác. | UI nếu có, API/DB và security test; NOT_RUN |
| F02-AC04 | Manager/nhân viên và owner tenant khác yêu cầu branch ngoài phạm vi. | Không lộ dữ liệu tenant khác; đúng vai trò/phạm vi, đối chiếu 403/404 với contract. | API/DB test nhiều vai trò/tenant; NOT_RUN |
| F02-AC05 | Tenant test ba ngành hợp lệ và tenant legacy ENTERTAINMENT riêng. | Ba giá trị hợp lệ đọc được; xử lý legacy theo quyết định đã duyệt, không tự gán ngành. | API/DB ba ngành và legacy; UI owner legacy đã kiểm tra; PARTIAL |
| F02-AC06 | API lỗi, branch không còn được cấp hoặc localStorage cũ không hợp lệ. | UI hiển thị lỗi rõ ràng; không dùng branch mẫu hoặc branch mất quyền như dữ liệu server. | Browser thực và test storage/security; NOT_RUN |

## Quyết định đã nhận và phần còn xác minh

1. **KI-19:** người dùng chọn giữ nguyên `ENTERTAINMENT`, yêu cầu phân loại; không tự chuyển ngành hoặc sửa dữ liệu thật. Cần triển khai và xác minh thông báo/chặn an toàn.
2. **Cấp branch cho owner:** người dùng chọn tự cấp branch mới cho owner tạo branch. Cần xác minh transaction, `/auth/me` và UI.
3. **Trạng thái branch:** người dùng chọn chuyển sang branch còn quyền và thông báo khi branch đang chọn mất quyền/vô hiệu hóa. Cần xác minh khi không còn branch; quyền hiển thị tên staff/cashier chưa được quyết định cụ thể.

## PLAN — vertical slice đến gate tiếp theo

1. Ba quyết định đã nhận từ người dùng; giữ System Admin onboarding ngoài phạm vi và hoàn thiện xác minh AC.
2. Chuẩn bị PostgreSQL test độc lập theo F00; xác minh identity/container/volume/JDBC, Flyway validation; tạo ít nhất hai tenant và hai branch fixture.
3. Tái sử dụng tenant/branch API và workspace/session, trace UI → API → DB → reload/localStorage. Xác minh vai trò và dữ liệu ngành; chỉ sửa trong phạm vi chốt, dùng migration mới nếu cần.
4. Chạy test unit/integration/security/FE và browser E2E; ghi command, exit, DB/profile, pass/fail/skip. Kiểm tra SonarQube từng file code thay đổi; không nhầm với project Quality Gate.
5. Cập nhật từng AC và known issues; dừng REVIEW để người dùng nghiệm thu. Chỉ VERIFIED sau khi đạt gate và có quyết định người có thẩm quyền.
