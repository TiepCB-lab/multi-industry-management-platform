# 08. Bảo Mật & Yêu Cầu Phi Chức Năng (Security & Non-Functional Requirements)

> Cập nhật 06/12/2026: các ngưỡng và quy tắc trong tài liệu là yêu cầu thiết kế; không suy ra đã đạt p95 hay toàn bộ tổ hợp phân quyền từ thiết kế. Xác nhận bằng kiểm thử và điều kiện tải thực tế.

---

## 1. Kiến Trúc Xác Thực & Phân Quyền (Authentication & Authorization)

Hệ thống triển khai cơ chế bảo mật theo mô hình **Zero-Trust REST Security** dựa trên **Spring Security** và **JSON Web Token (JWT)** không lưu trạng thái (Stateless).

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client App (POS / Web)
    participant Filter as JwtAuthenticationFilter
    participant Context as TenantContextHolder
    participant SecFilter as Spring Security FilterChain
    participant Controller as REST Controller
    participant Service as Business Domain Service

    Client->>Filter: HTTP Request + Header [Authorization: Bearer <jwt>]
    Filter->>Filter: Giải mã & Kiểm tra chữ ký JWT
    alt Token không hợp lệ hoặc hết hạn
        Filter-->>Client: HTTP 401 Unauthorized (RFC 7807)
    else Token hợp lệ
        Filter->>Context: Thiết lập TenantContext(tenantId, branchIds, userId)
        Filter->>SecFilter: Set Authentication(Username, Roles)
        SecFilter->>SecFilter: Kiểm tra quyền hạn đường dẫn (@PreAuthorize)
        alt Không đủ quyền vai trò
            SecFilter-->>Client: HTTP 403 Forbidden
        else Đủ quyền vai trò
            SecFilter->>Controller: Chuyển tiếp Request
            Controller->>Service: Gọi nghiệp vụ
            Service->>Context: Lấy tenantId hiện tại
            Service->>Service: Thực thi truy vấn có điều kiện WHERE tenant_id = ?
            Service-->>Client: HTTP 200 OK
        end
    end
```

### 1.1. Cấu trúc Payload của JWT Token
```json
{
  "sub": "user_11111111-1111-1111-1111-111111111111",
  "iss": "multi-industry-platform",
  "iat": 1760619600,
  "exp": 1760706000,
  "tenant_id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  "branch_ids": [
    "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
  ],
  "roles": [
    "ROLE_CASHIER"
  ],
  "full_name": "Nguyen Van A"
}
```

### 1.2. Mã hóa Mật khẩu & Chính sách Lưu trữ
* Sử dụng giải thuật **BCrypt** với độ phức tạp `cost = 12`.
* Tuyệt đối không lưu mật khẩu dạng plain-text hoặc MD5/SHA-1.
* Cơ chế khóa tài khoản: Sau 5 lần nhập sai liên tiếp, tài khoản tạm khóa trong 15 phút.

---

## 2. Chiến Lược Cách Ly Dữ Liệu Đa Người Thuê (Multi-Tenant Data Isolation)

Rò rỉ dữ liệu chéo giữa các doanh nghiệp (Cross-Tenant Data Leakage) là rủi ro bảo mật nghiêm trọng nhất đối với một hệ thống SaaS/Platform. Hệ thống áp dụng chiến lược phòng thủ chiều sâu (Defense-in-Depth):

### 2.1. Tầng Bối Cảnh (Context Layer)
* Sử dụng `TenantContextHolder` dựa trên `ScopedValue` (tính năng hiện đại của Java 25) hoặc `ThreadLocal` có cơ chế dọn dẹp bắt buộc (`clean-up in finally block`).
* Khi một request bắt đầu, `JwtAuthenticationFilter` trích xuất `tenant_id` từ Token và đưa vào Context.

### 2.2. Tầng Nghiệp Vụ (Domain Service Layer)
* Mọi câu lệnh truy xuất entity theo ID từ client gửi lên **BẮT BUỘC** phải kèm theo `tenant_id`:
  ```java
  // Đúng chuẩn:
  Order order = orderRepository.findByIdAndTenantId(orderId, tenantContext.getTenantId())
      .orElseThrow(() -> new ResourceNotFoundException("Đơn hàng không tồn tại"));
  
  // Nghiêm cấm:
  Order order = orderRepository.findById(orderId); // NGUY CƠ RÒ RỈ DỮ LIỆU!
  ```
* Nếu kẻ tấn công cố tình đoán ID của tenant khác, hệ thống sẽ trả về **HTTP 404 Not Found** (thay vì 403 Forbidden) để ngăn chặn hành vi dò quét mã định danh (Enumeration Attack).

---

## 3. Chiến Lược Tương Tranh & Tính Nhất Quán Giao Dịch (Concurrency Matrix)

| Thao Tác Nghiệp Vụ | Rủi Ro Tương Tranh | Cơ Chế Bảo Vệ Kiến Trúc | Cơ Sở Lý Do |
| :--- | :--- | :--- | :--- |
| **Bắt đầu Phiên (Start Session)** | 2 thu ngân cùng bấm mở 1 bàn bi-a đồng thời. | **1. Pessimistic Lock** (`SELECT ... FOR UPDATE` trên Resource).<br>**2. Partial Unique Index** (`uq_active_resource_session`). | Ngăn chặn tuyệt đối việc sinh ra 2 phiên cùng chạy trên 1 bàn; đảm bảo tính toàn vẹn 100% ở cấp CSDL. |
| **Cập nhật Đơn hàng (Add/Edit Items)** | Thu ngân và nhân viên phục vụ cùng sửa món trên 1 đơn hàng. | **Optimistic Locking** (`@Version Long version` trên entity `Order`). | Tránh khóa cứng bảng đơn hàng; nếu xung đột, thông báo người dùng tải lại dữ liệu mới nhất. |
| **Thanh toán Đơn hàng (Checkout & Pay)** | Thu ngân bấm nút thanh toán 2 lần hoặc mạng chập chờn gửi lặp request. | **1. Idempotency Key** (`uq_payment_idempotency`).<br>**2. Pessimistic Lock** trên Đơn hàng lúc chuyển trạng thái. | Chống thanh toán trùng lặp, không bao giờ trừ tiền 2 lần cho cùng một hóa đơn. |
| **Thay đổi Cấu hình (Activate Config)** | Quản trị viên kích hoạt cấu hình mới khi nhân viên đang mở đơn. | **Snapshot Versioning:** Giao dịch cũ dùng bản snapshot, giao dịch mới dùng bản `ACTIVE`. | Hoàn toàn không khóa hệ thống; quá trình chuyển giao phiên bản diễn ra êm đẹp (Zero Downtime). |

---

## 4. Yêu Cầu Phi Chức Năng (Non-Functional Requirements)

### 4.1. Hiệu năng & Khả năng Chịu tải (Performance)
* **P95 Latency:** Dưới **300ms** cho toàn bộ các API giao dịch thường ngày (Thêm món, Mở bàn, Thanh toán).
* **Connection Pooling:** Sử dụng **HikariCP** được tinh chỉnh sẵn trong Spring Boot:
  * `maximum-pool-size: 20`
  * `minimum-idle: 5`
  * `connection-timeout: 30000ms`
* **Bộ nhớ đệm cục bộ (In-Memory Caffeine Cache):** Sử dụng cache cho cấu hình `IndustryTemplate` và `TenantConfiguration` ít biến động, giải phóng tải cho PostgreSQL.

### 4.2. Nhật Ký & Khả Năng Quan Sát (Logging & Observability)
* Sử dụng chuẩn **Structured JSON Logging** qua Logback.
* Tích hợp **Spring Boot Actuator**:
  * Health check endpoint: `/actuator/health` (cho Docker Compose và Kubernetes kiểm tra liveness/readiness).
  * Metrics endpoint: `/actuator/metrics` (giám sát số lượng đơn hàng, thời gian phản hồi API, trạng thái kết nối CSDL).

### 4.3. Kiểm Toán & Truy Vết Hệ Thống (Audit Trail)
* Áp dụng `Spring Data JPA Auditing`: Tự động điền `created_at`, `created_by`, `updated_at`, `updated_by` cho mọi bản ghi.
* Lưu vết các hành động nhạy cảm vào bảng `audit_logs`: Hủy đơn hàng, hủy phiên chơi, điều chỉnh chiết khấu giá, thay đổi cấu hình doanh nghiệp.
