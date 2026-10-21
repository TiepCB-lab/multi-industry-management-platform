# 10. Chiến Lược Kiểm Thử & Nghiệm Thu (Testing & Acceptance Strategy)

---

## 1. Kim Tự Tháp Kiểm Thử (Testing Pyramid)

Để đảm bảo kiến trúc và mã nguồn vận hành ổn định trong suốt vòng đời dự án, nhóm triển khai chiến lược kiểm thử đa tầng:

```mermaid
graph TD
    Manual["5% E2E / Manual Demo Flow"]
    Concurrency["10% Concurrency & Concurrency Race Condition Tests"]
    Integration["25% Integration Tests (Testcontainers PostgreSQL)"]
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

---

## 3. Định Nghĩa Hoàn Thành (Definition of Done - DoD)

Một chức năng hoặc module chỉ được xem là hoàn thành khi đáp ứng trọn vẹn 6 tiêu chuẩn:
1. **Kiến trúc & Thiết kế:** Tuân thủ đúng ranh giới package và quy tắc giao tiếp giữa các module (không gọi repository chéo).
2. **Kiểm thử tự động:** Độ phủ kiểm thử đạt tối thiểu 80% cho tầng nghiệp vụ (Domain Services & Pricing Strategies).
3. **An toàn tương tranh:** Vượt qua bài kiểm tra Concurrency Test không có hiện tượng deadlock hoặc sai lệch dữ liệu.
4. **Bảo mật & Phân quyền:** Có kiểm thử xác thực Tenant Isolation và RBAC tương ứng.
5. **Cơ sở dữ liệu:** File di chuyển Flyway SQL chạy thành công trên PostgreSQL, có đủ các chỉ mục cần thiết.
6. **Tài liệu hóa:** Được cập nhật vào OpenAPI/Swagger và tài liệu kiến trúc tương ứng.
