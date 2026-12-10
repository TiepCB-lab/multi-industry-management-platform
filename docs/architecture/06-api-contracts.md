# 06. Hợp Đồng Giao Diện Lập Trình (API Contracts)

> F-ADMIN (08/12/2026): Khu vực `/api/v1/admin/**` yêu cầu `ROLE_SYSTEM_ADMIN` và không phụ thuộc `X-Branch-Id`: `GET /context`, `GET /dashboard`, `GET/POST /tenants`, `GET/PATCH /tenants/{id}`, `POST /tenants/{id}/{suspend,activate,owners}`, `GET /owners`, `PATCH /owners/{id}`, `POST /owners/{id}/{deactivate,activate,reset-password,unlock}`, `GET /audit`, `GET /health`. Người dùng có `mustChangePassword=true` chỉ được phép gọi `/api/v1/auth/{me,password,logout}`; mọi endpoint khác bị từ chối HTTP 403 với `code="PASSWORD_CHANGE_REQUIRED"`. Bootstrap System Admin chạy bởi operator ở chế độ non-web, không có endpoint công khai; xem README.

> Cập nhật 10/12/2026: tài liệu gồm hợp đồng thiết kế và ghi chú triển khai; controller/DTO là nguồn đối chiếu hành vi hiện tại. F17 xem [sơ đồ mặt bằng](12-resource-floor-plans.md). Swagger UI và OpenAPI có trong môi trường phát triển (`/swagger-ui.html`, `/v3/api-docs`), tắt theo profile `production`/`prod`; đăng nhập là endpoint công khai, các API bảo vệ yêu cầu Bearer theo quyền. Test contract xác minh các điểm chính, không chứng nhận toàn bộ endpoint.

---

## 1. Chuẩn Mực Thiết Kế REST API (API Design Standards)

Hệ thống tuân thủ nghiêm ngặt các nguyên tắc RESTful API hiện đại:
1. **Định dạng dữ liệu:** Bắt buộc `Content-Type: application/json; charset=UTF-8` cho cả Request và Response.
2. **Quy ước URL:** Sử dụng danh từ số nhiều, chữ thường, phân cách bằng dấu gạch ngang (kebab-case) và tiền tố phiên bản `/api/v1/**`.
3. **Mã trạng thái HTTP chuẩn:**
   * `200 OK`: Truy vấn hoặc cập nhật thành công.
   * `201 Created`: Tạo mới thực thể thành công (kèm header `Location` nếu phù hợp).
   * `204 No Content`: Xóa thành công hoặc không có dữ liệu trả về.
   * `400 Bad Request`: Dữ liệu đầu vào vi phạm quy tắc validation.
   * `401 Unauthorized`: Chưa đăng nhập hoặc token JWT không hợp lệ/hết hạn.
   * `403 Forbidden`: Người dùng không có quyền truy cập tài nguyên hoặc khác Tenant.
   * `404 Not Found`: Không tìm thấy tài nguyên theo ID.
   * `409 Conflict`: Xung đột trạng thái nghiệp vụ (vd: Bàn đã có phiên đang chạy).
   * `500 Internal Server Error`: Lỗi máy chủ không mong muốn.
4. **Quy ước Header:**
   * `Authorization: Bearer <JWT_TOKEN>` (Bắt buộc cho mọi API nghiệp vụ).
   * `X-Branch-Id: <UUID>` (Tùy chọn/Bắt buộc đối với nhân viên thao tác trên chi nhánh cụ thể).
   * `Idempotency-Key: <String>` (Bắt buộc khi ghi nhận thanh toán; API tạo đơn hiện không nhận header này).

---

## 2. Chuẩn Phản Hồi Lỗi Theo RFC 7807 (ProblemDetail Specification)

Mọi phản hồi lỗi từ hệ thống đều được chuẩn hóa theo chuẩn **RFC 7807 (Spring ProblemDetail)**:

```json
{
  "type": "https://api.multiindustry.com/errors/invalid-state-transition",
  "title": "Chuyển Đổi Trạng Thái Không Hợp Lệ",
  "status": 409,
  "detail": "Không thể kết thúc phiên đã hoàn tất hoặc bị hủy.",
  "instance": "/api/v1/sessions/8b387cf3-1f14-41d6-84d2-28ffb0981321/end",
  "code": "SESSION_ALREADY_COMPLETED",
  "timestamp": "2026-10-16T13:45:00.123Z",
  "invalidParams": [
    {
      "field": "status",
      "reason": "Trạng thái hiện tại là COMPLETED, yêu cầu phải là ACTIVE"
    }
  ]
}
```

Các lỗi nghiệp vụ do `BusinessRuleException` xử lý hiện có `code` mặc định `BUSINESS_RULE_VIOLATION`, hoặc mã cụ thể do nơi phát sinh cung cấp. Lỗi chuyển trạng thái dùng `INVALID_STATE_TRANSITION`. Lỗi không tìm thấy chỉ bổ sung `entityName` và `entityId` khi nơi phát sinh cung cấp rõ hai giá trị. Khi dùng các trường này, nơi phát sinh phải bảo đảm không tiết lộ tài nguyên thuộc tenant khác; chẳng hạn `CatalogService` chỉ phản hồi ID do client yêu cầu. Từ chối truy cập tenant vẫn trả 404 chung theo ADR-007.

---

## 3. Danh Mục Chi Tiết Các Điểm Cuối (Endpoint Inventory)

### 3.1. Phân hệ Định danh & Xác thực (Auth Module)

#### `POST /api/v1/auth/login`
* **Mô tả:** Đăng nhập lấy Bearer JWT token.
* **Quyền:** Public.
* **Request DTO:**
```json
{
  "username": "cashier_billiards",
  "password": "Password123!"
}
```
* **Response DTO (200 OK):**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsIn...",
  "tokenType": "Bearer",
  "expiresIn": 86400,
  "userId": "11111111-1111-1111-1111-111111111111",
  "tenantId": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  "username": "cashier_billiards",
  "fullName": "Nguyen Van A",
  "roles": ["ROLE_CASHIER"],
  "branchIds": ["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"]
}
```

`expiresIn` tính bằng giây. `GET /api/v1/auth/me` yêu cầu JWT còn hiệu lực và trả profile hiện tại; `POST /api/v1/auth/logout` thu hồi JWT hiện tại, thành công trả 204. Token thiếu, sai, hết hạn hoặc đã thu hồi bị từ chối 401.

---

### 3.2. Phân hệ Quản lý Tài nguyên (Resource Module)

#### `GET /api/v1/resources`
* **Mô tả:** Lấy danh sách tài nguyên (bàn/phòng) của chi nhánh kèm trạng thái hiện tại.
* **Quyền:** `ROLE_STAFF`, `ROLE_CASHIER`, `ROLE_BRANCH_MANAGER`, `ROLE_BUSINESS_OWNER`.
* **Query Params:** `branchId` (UUID, required), `status` (AVAILABLE, OCCUPIED), `resourceType`.
* **Response DTO (200 OK):**
```json
[
  {
    "id": "33333333-3333-3333-3333-333333333331",
    "code": "BIDA-01",
    "name": "Bàn Bida Lỗ 01",
    "resourceType": "TABLE_BILLIARDS",
    "capacity": 4,
    "status": "OCCUPIED",
    "currentSessionId": "44444444-4444-4444-4444-444444444441",
    "pricingPolicy": {
      "id": "22222222-2222-2222-2222-222222222221",
      "name": "Giá Bida Tiêu Chuẩn",
      "ratePerUnit": 60000.00,
      "unitDurationMinutes": 60
    }
  }
]
```

---

### 3.3. Phân hệ Quản lý Phiên (Session Module - Entertainment)

#### `POST /api/v1/sessions/start`
* **Mô tả:** Bắt đầu phiên chơi cho bàn bi-a hoặc phòng karaoke. Tự động sinh Order liên kết.
* **Quyền:** `ROLE_STAFF`, `ROLE_CASHIER`, `ROLE_BRANCH_MANAGER`.
* **Request DTO:**
```json
{
  "resourceId": "33333333-3333-3333-3333-333333333331"
}
```
* **Response DTO (201 Created):**
```json
{
  "sessionId": "44444444-4444-4444-4444-444444444441",
  "resourceId": "33333333-3333-3333-3333-333333333331",
  "resourceCode": "BIDA-01",
  "orderId": "55555555-5555-5555-5555-555555555551",
  "orderNumber": "ORD-20261016-0001",
  "startTime": "2026-10-16T13:30:00Z",
  "status": "ACTIVE"
}
```

#### `POST /api/v1/sessions/{id}/end`
* **Mô tả:** Kết thúc phiên, chốt thời gian sử dụng, tính cước giờ và cập nhật vào Đơn hàng.
* **Quyền:** `ROLE_STAFF`, `ROLE_CASHIER`, `ROLE_BRANCH_MANAGER`.
* **Response DTO (200 OK):**
```json
{
  "sessionId": "44444444-4444-4444-4444-444444444441",
  "resourceId": "33333333-3333-3333-3333-333333333331",
  "orderId": "55555555-5555-5555-5555-555555555551",
  "startTime": "2026-10-16T13:30:00Z",
  "endTime": "2026-10-16T14:45:00Z",
  "durationMinutes": 75,
  "billedBlocks": 2,
  "timeCharge": 75000.00,
  "status": "COMPLETED",
  "order": {
    "id": "55555555-5555-5555-5555-555555555551",
    "orderNumber": "ORD-20261016-0001",
    "subtotal": 50000.00,
    "timeCharge": 75000.00,
    "totalAmount": 125000.00,
    "status": "PENDING_PAYMENT"
  }
}
```

---

### 3.4. Phân hệ Quản lý Đơn hàng (Order Module)

#### `POST /api/v1/orders`
* **Mô tả:** Tạo đơn hàng mới (Áp dụng cho F&B hoặc đơn mang về).
* **Quyền:** `ROLE_STAFF`, `ROLE_CASHIER`, `ROLE_BRANCH_MANAGER`.
* **Request DTO:**
```json
{
  "branchId": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  "resourceId": "33333333-3333-3333-3333-333333333332",
  "notes": "Bàn ngồi gần cửa sổ"
}
```

#### `POST /api/v1/orders/{id}/items`
* **Mô tả:** Thêm món ăn, đồ uống hoặc dịch vụ vào đơn hàng.
* **Quyền:** `ROLE_STAFF`, `ROLE_CASHIER`.
* **Request DTO:**
```json
{
  "catalogItemId": "66666666-6666-6666-6666-666666666661",
  "quantity": 2
}
```
* **Response DTO (200 OK):**
```json
{
  "orderId": "55555555-5555-5555-5555-555555555551",
  "items": [
    {
      "id": "77777777-7777-7777-7777-777777777771",
      "catalogItemId": "66666666-6666-6666-6666-666666666661",
      "itemName": "Nước Ngọt Redbull",
      "unitPrice": 20000.00,
      "quantity": 2,
      "totalPrice": 40000.00
    }
  ],
  "subtotal": 40000.00,
  "timeCharge": 0.00,
  "totalAmount": 40000.00,
  "status": "OPEN"
}
```

---

### 3.5. Phân hệ Thanh toán Mô phỏng (Simulated Payment Module)

#### `POST /api/v1/orders/{id}/payments`
* **Mô tả:** Ghi nhận thanh toán mô phỏng cho đơn hàng. Hỗ trợ Idempotency.
* **Quyền:** `ROLE_CASHIER`, `ROLE_BRANCH_MANAGER`.
* **Headers:** `Idempotency-Key: pay-req-20261016-001`
* **Request DTO:**
```json
{
  "paymentMethod": "CASH",
  "amountPaid": 125000.00,
  "notes": "Khách trả đủ tiền mặt"
}
```
* **Response DTO (200 OK):**
```json
{
  "paymentId": "88888888-8888-8888-8888-888888888881",
  "orderId": "55555555-5555-5555-5555-555555555551",
  "paymentMethod": "CASH",
  "amountPaid": 125000.00,
  "paymentStatus": "SUCCESS",
  "transactionReference": "TXN-SIM-20261016-8941",
  "recordedAt": "2026-10-16T14:46:12Z",
  "orderStatus": "COMPLETED",
  "resourceReleased": true
}
```

---

### 3.6. Phân hệ Báo cáo Phân tích (Analytics & Reporting Module)

#### `GET /api/v1/analytics/revenue/daily`
* **Mô tả:** Lấy báo cáo doanh thu theo ngày từ schema `analytics` (do ETL tổng hợp).
* **Quyền:** `ROLE_BUSINESS_OWNER`, `ROLE_BRANCH_MANAGER`.
* **Query Params:** `branchId` (optional), `startDate=2026-10-01`, `endDate=2026-10-16`.
* **Response DTO (200 OK):**
```json
{
  "tenantId": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  "branchId": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  "reportPeriod": {
    "startDate": "2026-10-01",
    "endDate": "2026-10-16"
  },
  "summary": {
    "totalRevenue": 48500000.00,
    "productRevenue": 28000000.00,
    "timeServiceRevenue": 20500000.00,
    "totalOrdersCompleted": 320,
    "averageOrderValue": 151562.50
  },
  "dailyBreakdown": [
    {
      "date": "2026-10-15",
      "revenue": 3450000.00,
      "orderCount": 24,
      "occupancyRatePercentage": 78.5
    }
  ]
}
```


### API tenant, chi nhánh và danh mục (triển khai hiện tại)

| Phương thức và đường dẫn | Quyền | Mô tả |
|---|---|---|
| POST /api/v1/tenants | SYSTEM_ADMIN | Tạo tenant: code, name, industryType |
| GET /api/v1/tenants/{id} | SYSTEM_ADMIN; BUSINESS_OWNER trong tenant | Xem tenant |
| PUT /api/v1/tenants/{id}/status | SYSTEM_ADMIN | Đổi trạng thái bằng body `{"status":"ACTIVE"}` |
| GET /api/v1/branches và /{id} | BUSINESS_OWNER, BRANCH_MANAGER | Manager chỉ xem chi nhánh được cấp trong JWT |
| POST /api/v1/branches; PUT /api/v1/branches/{id} | BUSINESS_OWNER | Body code, name, address, phone, isActive; tenant lấy từ JWT |
| GET /api/v1/catalog/items và /{id} | BUSINESS_OWNER, BRANCH_MANAGER, CASHIER, STAFF | Danh mục theo tenant trong JWT |
| POST /api/v1/catalog/items; PUT /api/v1/catalog/items/{id} | BUSINESS_OWNER | Body code, name, category, unit, basePrice, itemType, isActive |
| DELETE /api/v1/catalog/items/{id} | BUSINESS_OWNER | Ngừng bán, giữ bản ghi lịch sử; trả 204 |

Mã được trim khoảng trắng và duy nhất theo tenant (tenant code duy nhất toàn hệ thống). Giá là số không âm, tối đa 13 chữ số nguyên và hai chữ số thập phân; loại là `PRODUCT` hoặc `SERVICE`. Mã trùng trả 409; ID không thuộc tenant trả 404. Các trường body bắt buộc phải có, ngoại trừ address và phone của chi nhánh. JWT và quyền được xác thực ở backend; không nhận tenantId do frontend tự cung cấp.

Kiểm thử tích hợp PostgreSQL: `ManagementPostgresIntegrationTest` chỉ chạy khi đặt `MIMP_TEST_POSTGRES_URL`, `MIMP_TEST_POSTGRES_USER` và `MIMP_TEST_POSTGRES_PASSWORD`. Chỉ trỏ tới database kiểm thử riêng vì test áp dụng Flyway và tạo dữ liệu; không dùng database sản phẩm.


### API bàn/phòng: phạm vi đã triển khai

- `GET /api/v1/resources?branchId={id}`: lấy danh sách trong chi nhánh được JWT cấp quyền; hỗ trợ lọc `status` và `resourceType`. `GET /api/v1/resources/{id}` xem chi tiết.
- `POST /api/v1/resources`: owner/manager tạo tài nguyên với `branchId`, `code`, `name`, `resourceType`, `capacity`, `status`. Chi nhánh phải thuộc tenant và được cấp trong JWT; trạng thái ban đầu phải là `AVAILABLE`.
- `PUT /api/v1/resources/{id}`: owner/manager sửa cùng các trường trên, không chuyển chi nhánh hoặc đặt trực tiếp `OCCUPIED`. Trạng thái có thể chuyển qua lại giữa `AVAILABLE` và `MAINTENANCE` hoặc `RESERVED`.
- `DELETE /api/v1/resources/{id}`: xóa khi không có phiên/đơn liên quan. Trả 409 nếu đang phục vụ hoặc đã có lịch sử, tránh mất liên kết lịch sử.

Sửa/xóa bị từ chối khi có session `ACTIVE`, order `OPEN`/`PENDING_PAYMENT`, trạng thái `OCCUPIED` hoặc `currentSessionId`. Các thao tác ghi khóa hàng tài nguyên bằng `SELECT FOR UPDATE`. Module phiên hiện có dùng khóa tài nguyên khi mở phiên; cần tiếp tục kiểm thử đồng thời và kiểm tra tenant/chi nhánh theo JWT ở các endpoint phiên. Phản hồi hiện tại là entity bàn/phòng; ví dụ `pricingPolicy`/`currentSessionId` và các tích hợp ở phần trên mô tả mục tiêu, chưa phải tất cả đã thực hiện.
