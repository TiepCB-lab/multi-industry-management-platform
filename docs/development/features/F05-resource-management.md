# F05 — Quản lý tài nguyên theo ngành và chi nhánh

- Trạng thái: nghiệm thu một phần; người dùng cho phép tiếp tục F06 và kiểm tra phần UI đang phục vụ sau F10; chưa VERIFIED. Reviewer: người dùng.
- Nguồn: [REQ-RES-01, REQ-RES-02, REQ-TEN-03](../../architecture/01-project-scope-and-requirements.md); [roadmap](../FEATURE_ROADMAP.md).
- Actor: owner, manager quản lý; staff, cashier đọc theo quyền. Ngành: F&B, bi-a, karaoke. Phụ thuộc F02–F03 đã VERIFIED; F04 VERIFIED theo xác nhận người dùng.
- Phạm vi: danh sách, tạo/sửa bàn/phòng theo ngành và chi nhánh, trạng thái, xác thực dữ liệu, phân quyền và xử lý lỗi. Vận hành đơn/phiên thuộc F07–F10; sơ đồ mặt bằng là F17. Không tự chuyển ngành legacy.
- UI dùng [ResourcesPage](../../../frontend/src/modules/resources/ResourcesPage.tsx) và [resourcesApi](../../../frontend/src/modules/resources/resourcesApi.ts); cache theo tenant/branch. API [ResourceController](../../../backend/src/main/java/com/multiindustry/platform/modules/resource/web/ResourceController.java), [ResourceService](../../../backend/src/main/java/com/multiindustry/platform/modules/resource/service/ResourceService.java) và [IndustryResourcePolicy](../../../backend/src/main/java/com/multiindustry/platform/modules/resource/service/IndustryResourcePolicy.java). DB `operational_resources`, migration [V3](../../../backend/src/main/resources/db/migration/V3__init_resources_and_sessions.sql). Sơ đồ prototype localStorage không thuộc phạm vi này.

## Acceptance criteria

| ID | Điều kiện và thao tác | Kết quả mong đợi | Phương pháp | Trạng thái |
|---|---|---|---|---|
| F05-AC01 | Xem tài nguyên của từng chi nhánh được cấp và tải lại. | Tên, mã, loại, sức chứa, trạng thái và chi nhánh khớp API/DB; không lẫn chi nhánh. | UI → API → DB; reload | PARTIAL |
| F05-AC02 | Kiểm tra F&B, bi-a, karaoke; tạo bàn/phòng. | Tên giao diện và loại tài nguyên phù hợp ngành; dữ liệu còn sau reload; backend từ chối loại sai. | UI/API/DB ba ngành | PARTIAL |
| F05-AC03 | Owner/manager sửa thông tin, sức chứa, trạng thái hợp lệ. | Dữ liệu đúng và tồn tại sau reload; trạng thái đang phục vụ không bị sửa trái phép. | UI/API/DB | PARTIAL |
| F05-AC04 | Staff/cashier đọc và thử ghi; thay ID tenant/branch hoặc header. | Chỉ owner/manager được ghi trong phạm vi; dữ liệu ngoài quyền không lộ. | UI/API security | PARTIAL |
| F05-AC05 | Dữ liệu thiếu, mã trùng, sức chứa sai, API lỗi hoặc ngành legacy chưa rõ. | Có thông báo rõ; không tạo dữ liệu giả hoặc tự phân loại ngành. | UI/API/DB | PARTIAL |
| F05-AC06 | Thao tác với bàn/phòng đang phục vụ hoặc có lịch sử. | Server bảo toàn phiên/đơn và từ chối thao tác không hợp lệ; không mất lịch sử. | API/DB; UI nếu có thao tác | PARTIAL |

## Thiết kế lát cắt và test

Tái sử dụng API và bảng hiện có, không sửa migration đã áp dụng. Đồng bộ hiển thị thao tác theo profile hiện tại nhưng backend là nơi thực thi quyền. Kiểm tra trên PostgreSQL độc lập xác định tên, port, container và mount trước khi ghi; không dùng DB chính. Chạy regression backend resource/industry, frontend build/test và kiểm tra Sonar từng file. Browser và checklist nghiệm thu vẫn cần người dùng; không coi MockMvc hoặc SSR là browser E2E.

## Nhật ký

03/12/2026: người dùng cho phép tiếp tục F06 và quay lại mục kiểm tra bàn/phòng đang phục vụ, nút Sửa và Xem phiên của F05 sau khi hoàn thành F10. Phần này vẫn CHƯA KIỂM TRA qua UI, không đánh dấu PASS hay VERIFIED; backend đã có bằng chứng test riêng. Owner: nhóm F05/F07–F10; reviewer: người dùng.

03/12/2026: khởi tạo F05 theo yêu cầu, F04 VERIFIED theo xác nhận người dùng. Audit thấy backend chỉ cho owner/manager ghi nhưng UI hiện nút thêm/sửa cho mọi vai trò; đã điều chỉnh UI theo profile hiện tại, backend vẫn kiểm quyền. Node 22 build và 16 test frontend liên quan đạt; kiểm tra role dùng SSR/mock. Sonar CLI ECONNREFUSED, chưa xác nhận từng file. Các thay đổi F04/Jackson/Sonar trước đó vẫn nằm trong working tree, không coi là baseline sạch.

03/12/2026: PostgreSQL test độc lập `mimp_f05_test` trên loopback 55446, container tmpfs không mount volume, Flyway validation bật: `mvnw.cmd -o -B -Dtest=IndustryResourcePostgresTest,ResourcePostgresIntegrationTest,ResourceApiTest test` exit 0, 10 pass, 0 fail/error/skip, V1–V15 áp dụng. Test bao gồm ngành, legacy, RBAC, branch/tenant, sức chứa, trạng thái đang phục vụ và lịch sử; MockMvc/PostgreSQL, không phải browser E2E. Container và log tạm đã xóa, backend/PostgreSQL chính vẫn chạy. Frontend Node 22 build và 16 test pass, có cảnh báo WebSocket test port 24678 bị sử dụng, không làm test fail. Chờ người dùng kiểm tra giao diện; không tự VERIFIED.

03/12/2026: người dùng xác nhận các mục checklist giao diện F05 đã thông qua, ngoại trừ bàn/phòng đang phục vụ, Sửa vô hiệu và Xem phiên vì trang phiên và đơn hàng chưa tích hợp. Không báo phần này PASS; cần kiểm tra E2E khi F07/F09/F10 khả dụng. Hộp thoại thêm chi nhánh dùng lại `closeOnBackdrop={false}` theo yêu cầu, Node 22 build và 8 test frontend liên quan đạt; chưa kiểm tra browser với owner. Sonar CLI ECONNREFUSED; Graphify update exit 0. Chờ review, chưa VERIFIED.
