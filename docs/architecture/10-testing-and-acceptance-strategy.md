# 10. Chiến Lược Kiểm Thử & Nghiệm Thu (Testing & Acceptance Strategy)

> **Cập nhật đối soát 10/12/2026:** Trên PostgreSQL 16 test độc lập, batch ETL thật và kiểm thử đối chiếu dashboard/Data Mart đạt. Mẫu hai doanh nghiệp, ba chi nhánh qua 00:00 giờ Việt Nam ghi đúng ngày và tổng; thêm giao dịch muộn trong phạm vi replay rồi chạy lại không nhân đôi số liệu. Phiên bi-a 60 phút qua 00:00 được chia thành 0,5 giờ ở mỗi ngày; mẫu sản phẩm được đối soát theo chi nhánh. Khi một kết nối khác giữ advisory lock, batch ghi cảnh báo và bỏ qua lượt chạy. Mẫu tiền món 10.000,50 đ và thanh toán 10.001 đ cho thấy chênh 0,50 đ do làm tròn vẫn cần giải thích khi đối soát. Mô phỏng dữ liệu commit muộn với timestamp cũ hơn cửa sổ 5 phút không được batch mặc định thu nhận; chạy bù với cửa sổ 20 phút trên database test đã thu nhận. Đây là giới hạn cửa sổ replay, không chứng minh mọi trường hợp ghi đồng thời hay khôi phục. Các ghi chú cũ bên dưới được giữ làm lịch sử, không tự mô tả trạng thái hiện tại.

> Đây là chiến lược và một số kết quả tại thời điểm lịch sử; số lượng test, tài khoản demo và mức hoàn thành bên dưới không tự đại diện cho bản hiện tại. F17 đã được người dùng nghiệm thu. Không suy ra Quality Gate hoặc p95 đã đạt. Sơ đồ kiểm thử bên dưới mô tả mục tiêu thiết kế; cấu hình hiện hành dùng PostgreSQL service/container độc lập và biến môi trường test, không có bằng chứng dự án dùng thư viện Testcontainers.

---

## 1. Kim Tự Tháp Kiểm Thử (Testing Pyramid)

Để đảm bảo kiến trúc và mã nguồn vận hành ổn định trong suốt vòng đời dự án, nhóm triển khai chiến lược kiểm thử đa tầng:

```mermaid
graph TD
    Manual["5% E2E / Manual Demo Flow"]
    Concurrency["10% Concurrency & Concurrency Race Condition Tests"]
    Integration["25% Integration Tests (PostgreSQL test độc lập)"]
    API["20% REST API & Security Tests (MockMvc)"]
    Unit["40% Unit Tests (Domain Invariants, Pricing, FSM)"]

    Manual --> Concurrency --> Integration --> API --> Unit
```

### 1.1. Tầng Kiểm Thử Đơn Vị (Unit Tests - 40%)
* **Công cụ:** JUnit 5, Mockito, AssertJ.
* **Mục tiêu:**
  * Kiểm thử các phép tính của Value Object `Money` (cộng, trừ, nhân, làm tròn).
  * Kiểm thử thuật toán tính cước thời gian `TimeBasedPricingStrategy` với đầy đủ các ca biên (`actualDuration < minimumDuration`, làm tròn `CEILING`, `FLOOR`, `HALF_UP`).
  * Kiểm thử ma trận chuyển trạng thái của Bounded FSM (chuyển hợp lệ vs ném lỗi khi gặp chuyển dịch bất hợp pháp).

### 1.2. Tầng Kiểm Thử Tích Hợp (Integration Tests - 25%)
* **Công cụ:** Spring Boot Test, **Testcontainers PostgreSQL**.
* **Mục tiêu:**
  * Chạy trên một instance PostgreSQL thật thông qua Docker container, không dùng H2 In-Memory nhằm kiểm thử chính xác:
    - Ràng buộc Partial Unique Index `uq_active_resource_session`.
    - Các kịch bản khóa dòng `Pessimistic Locking` (`SELECT ... FOR UPDATE`).
    - Các kịch bản kiểm soát phiên bản `Optimistic Locking` (`@Version`).
    - Sự toàn vẹn của các file di chuyển dữ liệu Flyway (`V1` đến `V6`).

### 1.3. Tầng Kiểm Thử API & Phân Quyền (REST API & Security Tests - 20%)
* **Công cụ:** `MockMvc`, `@WithMockUser`, Security Test DTOs.
* **Mục tiêu:**
  * Xác thực việc từ chối truy cập khi thiếu token JWT (401 Unauthorized).
  * Xác thực việc từ chối khi vai trò không đủ thẩm quyền (403 Forbidden).
  * Xác thực việc trả về mã lỗi chuẩn RFC 7807 kèm thông báo chi tiết khi vi phạm validation.

### 1.4. Tầng Kiểm Thử Tương Tranh (Concurrency Stress Tests - 10%)
* **Công cụ:** `java.util.concurrent.CountDownLatch`, `ExecutorService`.
* **Mục tiêu:** Mô phỏng 20-50 luồng gửi request đồng thời để chứng minh hệ thống không bị lỗi dữ liệu race condition.

---

## 2. Xác Thực 14 Kịch Bản Kiến Trúc Bắt Buộc (Scenarios A - N)

### Bổ sung nghiệm thu theo ngành (yêu cầu mới, chưa chứng minh đã đạt)

- Với ba tenant F&B, bi-a và karaoke riêng biệt, kiểm thử tạo/sửa tài nguyên đúng ngành thành công và gửi API trực tiếp với từng loại sai ngành bị từ chối; bao gồm payload cấu hình sai ngành.
- Kiểm tra giao diện chỉ đưa ra mẫu và tài nguyên hợp lệ; quán bi-a/karaoke vẫn bán được món và thanh toán kèm cước giờ.
- Rà soát dữ liệu cấu hình kết hợp có sẵn; kiểm tra không mất lịch sử và phiên/đơn đang mở vẫn kết thúc, thanh toán theo snapshot sau thay đổi cấu hình hợp lệ. Kết quả phụ thuộc phương án xử lý dữ liệu cũ được phê duyệt trong task triển khai.

| Kịch Bản (Scenario) | Mô Tả Tình Huống | Module Chịu Trách Nhiệm | Cơ Chế Bảo Vệ / Xử Lý | Kết Quả Kỳ Vọng | Phương Pháp Kiểm Thử Chứng Minh |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **A. Chu trình F&B** | Nhà hàng tạo đơn -> thêm món -> thanh toán. | `Order`, `Payment`, `Resource` | Transactional Service, Price Snapshot | Order đổi sang `COMPLETED`, Bàn chuyển về `AVAILABLE`. | Integration Test: Luồng hoàn chỉnh từ lúc tạo đơn đến thanh toán. |
| **B. Chu trình Bida** | Bắt đầu phiên -> tính cước giờ -> gọi thêm nước -> thanh toán. | `Session`, `Order`, `Pricing` | Liên kết 1-1 Session & Order, Time-based calculation | Tiền giờ chốt vào Order, tổng tiền = tiền giờ + nước, thanh toán gộp 1 lần. | Integration Test: Chạy phiên 75 phút, đối chiếu cước giờ và hóa đơn. |
| **C. Chu trình Karaoke** | Phòng karaoke mở phiên và kết thúc phiên chuẩn chỉ. | `Session`, `Resource` | FSM Hook, Server Clock | `startTime` & `endTime` ghi nhận chuẩn UTC, trạng thái phòng đồng bộ chính xác. | Unit & Integration Test: Mock Server Clock để kiểm tra độ dài phiên. |
| **D. Xung đột mở bàn** | 2 thu ngân bấm mở cùng 1 bàn bi-a tại cùng 1 thời điểm. | `Session`, `Resource` | `SELECT ... FOR UPDATE` + Partial Unique Index | 1 request thành công (201), 1 request thất bại (409 Conflict). | **Concurrency Test**: 20 luồng gửi đồng thời mở cùng 1 `resource_id`. |
| **E. Rò rỉ dữ liệu Tenant** | User Tenant A gửi request kèm ID của Tenant B. | `Security`, `ContextFilter` | `TenantContextHolder` + `findByIdAndTenantId` | Hệ thống trả về `HTTP 404` hoặc `403`, tuyệt đối không lộ dữ liệu Tenant B. | Security Test: Dùng JWT Tenant A để gọi API lấy Order của Tenant B. |
| **F. Thao tác vượt quyền** | Thu ngân (`ROLE_CASHIER`) cố tình gọi API hủy đơn hàng của Quản lý. | `Security` | `@PreAuthorize("hasRole('BRANCH_MANAGER')")` | Hệ thống chặn ngay tại tầng Filter và trả về `HTTP 403 Forbidden`. | Security Test: Mock user Cashier gọi endpoint `/cancel`. |
| **G. Kích hoạt Config lỗi** | Admin cố kích hoạt cấu hình có vòng lặp chết hoặc trạng thái không hỗ trợ. | `Configuration` | `ConfigurationValidator` | Hệ thống từ chối chuyển sang `ACTIVE`, trả về HTTP 400 kèm danh sách lỗi. | Unit Test: Nạp file JSON cấu hình hỏng vào Validator. |
| **H. Đổi giá khi phiên đang chạy** | Giá giờ đổi từ 60k lên 80k khi bàn đang chơi. | `Session`, `Pricing` | `pricing_snapshot` tại bảng `sessions` | Phiên vẫn áp dụng giá 60k như lúc mở, không bị đổi giá giữa chừng. | Integration Test: Mở phiên -> Sửa giá trong DB -> Đóng phiên -> Check cước. |
| **I. Thanh toán trùng lặp** | Thu ngân bấm nút thanh toán 2 lần do mạng chậm. | `Payment` | `Idempotency-Key` + Unique constraint | Request 1 thanh toán thành công; Request 2 trả về kết quả cũ, không trừ tiền 2 lần. | Integration Test: Gửi 2 request thanh toán có chung `Idempotency-Key`. |
| **J. ETL chạy lại sau sự cố** | Mẻ ETL bị đứt giữa chừng và được kích hoạt chạy lại. | `Python ETL` | `INSERT ... ON CONFLICT DO UPDATE` (Idempotent) | Số liệu trong `fact_daily_revenue` không bị nhân đôi, báo cáo khớp 100%. | ETL Integration Test: Chạy script ETL 2 lần liên tiếp cho cùng 1 ngày. |
| **K. Đổi giá món sau khi tạo đơn**| Giá bia tăng trong danh mục khi khách đang uống. | `Catalog`, `Order` | `OrderItem.unit_price_snapshot` | Đơn hàng hiện tại giữ nguyên đơn giá cũ; chỉ đơn tạo sau mới áp dụng giá mới. | Integration Test: Tạo đơn có món A -> Đổi giá món A -> Kiểm tra `order_items`. |
| **L. Chuyển trạng thái vô lý** | Gửi request kết thúc một phiên đã `COMPLETED`. | `FSM Engine` | State Transition Matrix Guard | Ném `IllegalStateException` và trả về mã lỗi HTTP 409 RFC 7807. | Unit Test: Gọi hàm `session.endSession()` khi trạng thái không phải `ACTIVE`. |
| **M. Tắt module có dữ liệu cũ** | Tenant tắt module `SESSIONS` khi đã có lịch sử chơi bida. | `Configuration` | Soft Module Disabling | Lịch sử đơn cũ vẫn xem được; chỉ chặn các thao tác mở phiên mới. | Integration Test: Tắt module Session -> Kiểm tra lịch sử -> Thử mở phiên mới. |
| **N. Khởi động lại ứng dụng** | Khởi động lại Spring Boot khi đã có DB migrations và config. | `Flyway`, `Spring Boot` | Flyway Checksum Verification, Cache Reload | Ứng dụng khởi động bình thường không có lỗi, tải đúng cấu hình đang `ACTIVE`. | Smoke Test: Stop container và Start lại container, kiểm tra Actuator Health. |

### Kết quả regression ngày 26/11/2026

Môi trường kiểm thử dùng PostgreSQL 17 riêng, Flyway V1–V12 và Java 25 với múi giờ JVM UTC. Suite chạy đủ 87 test, **86 đạt, 1 thất bại, 0 bỏ qua**. Ca thất bại duy nhất là `dashboardMatchesMartAfterRealBatch`. Giới hạn cache context Spring ở 4 trong lần chạy này để các pool kết nối không vượt giới hạn PostgreSQL.

| Kịch bản | Bằng chứng |
| --- | --- |
| A | `FnbEndToEndAC01Test` mở đơn tại bàn, thêm món, thanh toán và kiểm tra bàn trở về `AVAILABLE`. |
| B | `EntertainmentEndToEndAC02Test` đối chiếu cước, tiền món và thanh toán cho phiên bi-a 75 phút. |
| C | Bài kiểm thử phiên chạy thêm với tenant karaoke riêng, kiểm tra timestamp UTC và trạng thái phòng trước và sau thanh toán. |
| D | `SessionConcurrencyPostgresTest` gửi 20 yêu cầu mở cùng bàn, chỉ một yêu cầu tạo phiên và đơn. |
| E | `FnbEndToEndAC01Test` dùng JWT của tenant khác để đọc và hủy đơn, cả hai đều trả 404. |
| F | Thu ngân bị từ chối hủy đơn với 403. Quản lý cùng tenant hủy thành công, lưu lý do, trả bàn và không phát sinh thanh toán. |
| G | `FullFsmPostgresTest` nhận 400 khi tạo bản cấu hình thiếu đường thanh toán hoặc dùng sự kiện không hỗ trợ. `ConfigurationPostgresTest` kiểm tra giữ cấu hình cũ khi kích hoạt thất bại. |
| H | `SessionPostgresIntegrationTest` và `ConfigurationPostgresTest` đối chiếu tiền giờ theo snapshot khi bảng giá đổi giữa phiên. |
| I | `PaymentPostgresIntegrationTest` kiểm tra rollback và thanh toán lặp với cùng khóa idempotency. |
| J | **Chưa đạt.** Hai lần chạy batch thật đều thoát với mã 1 vì cột `public.branches.city` không tồn tại. Chưa thể xác nhận replay và đối soát mart. |
| K | `FnbEndToEndAC01Test` tăng giá danh mục từ 85.000 lên 95.000. Món đã thêm giữ giá 85.000, món trên đơn mới dùng giá 95.000. |
| L | Gọi kết thúc lần hai sau khi phiên đã `COMPLETED` trả 409 kèm `application/problem+json`. |
| M | `FullFsmPostgresTest` tắt module phiên qua cấu hình, nhận 409 khi mở phiên mới và vẫn hủy, đọc lại phiên cũ bằng quy tắc đã lưu. |
| N | Chạy JAR trên database sạch, kích hoạt cấu hình `v9.0`, dừng rồi mở lại ứng dụng trên cùng database. Cả hai lần health trả `UP` và phiên bản active vẫn là `v9.0`. |

Hướng xử lý J nằm ở ETL. Cần làm khớp truy vấn dimension với schema nguồn, rồi chạy hai batch cùng cửa sổ và đối chiếu từng tenant, chi nhánh, ngày nghiệp vụ bằng script đối soát bên dưới.

#### Đo p95 thăm dò

Chạy HTTP trên loopback với JAR Spring Boot và PostgreSQL 17 trong Docker. Hai tenant, mỗi tenant một chi nhánh. Dùng 5 luồng đồng thời, làm nóng 10 lượt, đo 100 lượt hoàn thành trong 3,19 giây. Mỗi lượt tạo đơn mang đi, thêm một món, checkout, thanh toán, mở và kết thúc phiên trên một bàn bi-a riêng. Checkout là bước chuẩn bị thanh toán. Phép đo dùng đồng hồ đơn điệu từ lúc gửi request đến khi đọc hết phản hồi và lấy phần tử thứ 95 sau khi sắp xếp 100 mẫu của từng API.

| API | Mẫu | p95 |
| --- | ---: | ---: |
| Tạo đơn | 100 | 49,83 ms |
| Thêm món | 100 | 49,33 ms |
| Thanh toán | 100 | 41,87 ms |
| Mở phiên | 100 | 63,03 ms |
| Kết thúc phiên | 100 | 41,34 ms |

Cả 100 lượt đều trả mã HTTP kỳ vọng. Các số đo thấp hơn ngưỡng 300 ms trong NFR-PERF-01 với mức tải thăm dò này. Checklist nghiệm thu p95 vẫn mở vì nhóm chưa chốt mức tải chuẩn.

Chuẩn bị đóng gói ngày 26/11: frontend `npm run build` thành công và `node --test tests/*.test.cjs` chạy từ thư mục `frontend` đạt 51/51. Vite cảnh báo một bundle lớn hơn 500 kB sau minify. Các test frontend này có dùng mock và chưa thay thế kiểm thử trình duyệt với server thật.

### Đối soát doanh thu: giới hạn cần xử lý

Thẻ đối soát chưa đạt: ETL hiện nhóm theo ngày tạo đơn, còn dashboard và quy trình đối soát nguồn dùng ngày thanh toán thành công. Với đơn tạo hôm trước và thanh toán hôm sau, hai phía sẽ ghi vào ngày khác nhau. Ngoài ra, transform chỉ tổng hợp đơn thay đổi trong cửa sổ, nhưng UPSERT thay toàn bộ dòng doanh thu ngày: nếu mẻ 1 có 100 và mẻ 2 thêm 60 cùng ngày, fact có thể bị thay thành 60 thay vì 160. Không thể kết luận đúng chỉ dựa trên việc chạy lại cùng một mẻ.

`analytics.fact_daily_revenue` hiện không lưu snapshot theo cutoff; `etl_batch_log` lưu checkpoint nhưng không tạo khả năng truy vấn trạng thái lịch sử của fact hoặc đơn. Vì vậy cần thống nhất grain theo ngày thanh toán, nguồn `SUCCESS`, chiến lược tính lại toàn bộ nhóm bị ảnh hưởng và snapshot/cutoff trước khi khẳng định đối soát bằng 0. Kiểm thử cần có ít nhất hai tenant, hai chi nhánh, đơn qua ngày, hai mẻ cùng ngày, replay và bản ghi tại biên cutoff. API `GET /api/v1/analytics/revenue/daily` chỉ đọc fact hiện có, không chứng nhận fact đã khớp nguồn.

Script [reconcile_daily_revenue.sql](../../data-platform/sql/reconcile_daily_revenue.sql) so sánh từng nhóm tenant/chi nhánh/ngày và hiện cả nhóm chỉ có ở một phía. Chỉ sử dụng kết quả khi dữ liệu nguồn và fact được cố định tại cùng cutoff; không dùng fact hiện tại để giả lập báo cáo tại một cutoff trong quá khứ. Các tham số ngày và cutoff dùng múi giờ Việt Nam.

### Regression dashboard và quyền

`ManagementDashboardPostgresTest` kiểm tra dashboard với dữ liệu PostgreSQL: chữ ký JWT bị sửa, token sai hoặc thiếu bị từ chối; header tenant/chi nhánh giả không thay đổi phạm vi; truy cập chi nhánh ngoài quyền bị chặn. Kiểm thử cũng so sánh KPI dashboard với một dòng fact được chuẩn bị có kiểm soát. Bài thử này không chạy ETL và không chứng minh KPI khớp mart sau batch thực tế; giới hạn đối soát phía trên vẫn còn.

Kết quả ngày 22/11/2026 trên PostgreSQL kiểm thử riêng: 21/21 bài kiểm thử quyền và dashboard đạt, bao gồm sửa payload tenant của JWT mà giữ nguyên chữ ký. Môi trường kiểm thử chạy các migration V1–V11 trừ V6; kết quả không bao gồm kiểm thử giao diện.

Bài `dashboardMatchesMartAfterRealBatch` là bài kiểm thử bổ sung có chủ đích chạy ETL thật: tạo thanh toán mẫu, chạy batch, rồi đối chiếu fact và dashboard. Ngày 22/11, batch thất bại vì `extract_dimension_sources` truy vấn `branches.city`, trong khi schema hiện tại không có cột này; vì thế chưa thể xác nhận KPI sau batch. Các khác biệt về ngày và tổng lũy kế ở trên vẫn cần được xử lý và kiểm thử sau khi batch chạy được.

Bài batch chỉ được bật với biến `MIMP_DASHBOARD_ETL_CONTAINER` có dạng `mimp-dashboard-test-...`, cơ sở dữ liệu kiểm thử riêng tên `mimp_test`, và `MIMP_DASHBOARD_ETL_DATABASE_URL` trỏ đến cơ sở đó qua `127.0.0.1` trong network namespace của container. Cần build image `mimp-dashboard-etl-test` từ `data-platform/pipeline/Dockerfile`, cấu hình các biến `MIMP_TEST_POSTGRES_*` và migration cho PostgreSQL riêng, rồi chạy Maven với `-Dtest=ManagementDashboardPostgresTest#dashboardMatchesMartAfterRealBatch`. Không dùng cơ sở dữ liệu thật cho bài thử này.

---

## 3. Định Nghĩa Hoàn Thành (Definition of Done - DoD)

Một chức năng hoặc module chỉ được xem là hoàn thành khi đáp ứng trọn vẹn 6 tiêu chuẩn:
1. **Kiến trúc & Thiết kế:** Tuân thủ đúng ranh giới package và quy tắc giao tiếp giữa các module (không gọi repository chéo).
2. **Kiểm thử tự động:** Độ phủ kiểm thử đạt tối thiểu 80% cho tầng nghiệp vụ (Domain Services & Pricing Strategies).
3. **An toàn tương tranh:** Vượt qua bài kiểm tra Concurrency Test không có hiện tượng deadlock hoặc sai lệch dữ liệu.
4. **Bảo mật & Phân quyền:** Có kiểm thử xác thực Tenant Isolation và RBAC tương ứng.
5. **Cơ sở dữ liệu:** File di chuyển Flyway SQL chạy thành công trên PostgreSQL, có đủ các chỉ mục cần thiết.
6. **Tài liệu hóa:** Được cập nhật vào OpenAPI/Swagger và tài liệu kiến trúc tương ứng.

---

## 4. Nghiệm Thu Hợp Đồng API & Fixtures Vận Hành (Card 2.4 — TV2)

Nhiệm vụ 2.4 bảo đảm toàn bộ dòng dữ liệu từ UI -> API -> Database thống nhất với hợp đồng đặc tả, bao gồm dữ liệu thành công và dữ liệu lỗi theo chuẩn RFC 7807.

### 4.1. Ma Trận Nghiệm Thu Endpoint & Mã Lỗi RFC 7807

| Phân hệ / Thao tác | Điểm cuối (Endpoint) | Quyền hợp lệ | Hành vi kỳ vọng (Success) | Kịch bản lỗi & Mã HTTP RFC 7807 |
| :--- | :--- | :--- | :--- | :--- |
| **Catalog - Danh sách** | `GET /api/v1/catalog/items` | Owner, Manager, Cashier, Staff | Trả về danh sách mặt hàng của Tenant (200 OK) | 401 Unauthorized khi thiếu/sai token |
| **Catalog - Thêm mới** | `POST /api/v1/catalog/items` | `ROLE_BUSINESS_OWNER` | Tạo mới mặt hàng, trả header `Location` (201 Created) | 400 Bad Request (`basePrice` < 0, thiếu tên); 403 Forbidden (Staff/Cashier); 409 Conflict (`code` đã tồn tại) |
| **Catalog - Vô hiệu hóa** | `DELETE /api/v1/catalog/items/{id}` | `ROLE_BUSINESS_OWNER` | Đổi `is_active = false` (204 No Content) | 404 Not Found (ID không thuộc Tenant) |
| **Resource - Danh sách** | `GET /api/v1/resources` | Owner, Manager, Cashier, Staff | Trả về danh sách bàn/phòng của chi nhánh (200 OK) | 404 Not Found khi `branchId` không thuộc Tenant hoặc ngoài phạm vi được cấp quyền |
| **Resource - Thêm mới** | `POST /api/v1/resources` | `ROLE_BUSINESS_OWNER`, `ROLE_BRANCH_MANAGER` | Tạo mới bàn/phòng trạng thái `AVAILABLE` (201 Created) | 400 Bad Request (thiếu `code`, `capacity` < 1); 403 Forbidden (`ROLE_STAFF`); 409 Conflict (trùng `code` trong chi nhánh hoặc trạng thái khác `AVAILABLE`) |
| **Resource - Cập nhật** | `PUT /api/v1/resources/{id}` | `ROLE_BUSINESS_OWNER`, `ROLE_BRANCH_MANAGER` | Cập nhật thông tin bàn/phòng (200 OK) | 409 Conflict (chuyển trạng thái bất hợp pháp hoặc bàn đang có phiên/đơn hoạt động) |
| **Resource - Xóa** | `DELETE /api/v1/resources/{id}` | `ROLE_BUSINESS_OWNER`, `ROLE_BRANCH_MANAGER` | Xóa bàn/phòng thành công (204 No Content) | 409 Conflict (bàn đã có lịch sử phiên hoặc đơn hàng) |

### 4.2. Bộ Suite Kiểm Thử Tự Động Minh Chứng

1. **Backend MockMvc Tests:**
   - `backend/src/test/java/.../modules/management/ManagementApiTest.java`: Kiểm thử Tenant, Branch và Catalog API (CRUD, RBAC, ProblemDetail 400, 403, 404, 409).
   - `backend/src/test/java/.../modules/resource/web/ResourceApiTest.java`: Kiểm thử Resource API (lọc branchId/status/resourceType, xác thực RBAC, 400 validation, 409 duplicate code & illegal transition, 404 not found).
   - `backend/src/test/java/.../modules/management/ResourcePostgresIntegrationTest.java`: Kiểm thử tích hợp Resource trên PostgreSQL container.
2. **Frontend Contract Tests (Node Test Runner):**
   - `frontend/tests/catalog-resource-api.test.cjs`: Kiểm thử toàn bộ các adapter `catalogApi.ts` và `resourcesApi.ts` bảo đảm URL, tham số URL, payload JSON và mã lỗi.
   - `frontend/tests/orders-api.test.cjs`: Kiểm thử POS Orders adapter bảo đảm CRUD, thanh toán kèm `Idempotency-Key`.
   - `frontend/tests/session-storage.test.cjs`: Kiểm thử session đa chi nhánh và xử lý 401.

### 4.3. Fixture Mẫu Nghiệp Vụ Đa Ngành

**Lưu ý dữ liệu cũ:** fixture V6 hiện gom bàn bi-a và phòng karaoke vào một tenant giải trí, không còn phản ánh quy tắc thí điểm đã chốt ngày 15/11/2026. Đây là hiện trạng cần đối chiếu và xử lý trong task dữ liệu/kiểm thử; không sửa migration V6 đã phát hành hoặc xóa dữ liệu thực tế để làm fixture khớp.

Tập tin `backend/src/main/resources/db/migration/V6__seed_demo_data.sql` cung cấp đầy đủ dữ liệu demo:
- 2 Tenant: F&B (`11111111-1111-1111-1111-111111111111`) & Entertainment (`22222222-2222-2222-2222-222222222222`).
- 2 Chi nhánh: Hoàn Kiếm (`b1111111-...`) & Cầu Giấy (`b2222222-...`).
- 2 Tài khoản demo: `admin` (Owner) & `cashier_billiards` (Cashier).
- 2 Bảng giá giờ: Bi-a 60k/h (`p1111111-...`) & Karaoke VIP 180k/h (`p2222222-...`).
- 7 Mặt hàng: Phở bò, Cà phê sữa, Trà đào, Nước suối (F&B); Redbull, Khoai tây chiên, Khăn lạnh (Giải trí).
- 6 Bàn/phòng: 3 Bàn ăn F&B (`BAN-01`..`03`), 2 Bàn bi-a (`BIA-01`..`02`), 1 Phòng karaoke Sapphire (`KARA-VIP1`).

