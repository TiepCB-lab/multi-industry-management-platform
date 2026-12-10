# Hợp Đồng Giao Diện Lập Trình (API Contracts)

Tài liệu này định nghĩa chi tiết hợp đồng giao tiếp giữa Frontend SPA (React + TypeScript) và Backend Modular Monolith (Spring Boot 3 + PostgreSQL).

---

## 1. Nguyên Tắc Thiết Kế API & Chuẩn Mã Lỗi

1. **Giao thức & Định dạng:** RESTful API qua HTTPS; định dạng dữ liệu chuẩn `application/json; charset=UTF-8`.
2. **Tiền tố phiên bản:** `/api/v1/**`
3. **Headers quy ước:**
   - `Authorization: Bearer <JWT>`: Bắt buộc cho toàn bộ API nghiệp vụ.
   - `X-Branch-Id: <UUID>`: Định danh chi nhánh nhân viên thao tác.
   - `Idempotency-Key: <UUID|String>`: Bắt buộc cho thao tác thanh toán hoặc tạo đơn hàng chống trùng lặp.
4. **Chuẩn mã lỗi RFC 7807 (`ProblemDetail`):**
   Mọi phản hồi lỗi (400, 401, 403, 404, 409, 500) trả về cấu trúc:
   ```json
   {
     "type": "https://mimp.vn/errors/state-conflict",
     "title": "Chuyển đổi trạng thái không hợp lệ",
     "status": 409,
     "detail": "Bàn/phòng đang phục vụ, không thể thay đổi hoặc xóa",
     "instance": "/api/v1/resources/r2222222-0001-0000-0000-000000000001",
     "timestamp": "2026-11-08T13:30:00Z",
     "invalidParams": {
       "field": "Lý do vi phạm nếu là lỗi 400 validation"
     }
   }
   ```

---

## 2. Danh Mục Endpoint Quản Trị & Vận Hành

### 2.1. Phân hệ Định danh & Xác thực (Auth)
- `POST /api/v1/auth/login`: Xác thực tài khoản và cấp phát JWT token có nhúng tenant, vai trò và chi nhánh.
  - Client: `frontend/src/modules/auth/authApi.ts`

### 2.2. Phân hệ Danh mục Hàng hóa & Dịch vụ (Catalog)
- Base URL: `/api/v1/catalog/items`
- Client: `frontend/src/modules/catalog/catalogApi.ts`

| Method | Endpoint | Quyền hạn (Roles) | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/catalog/items` | `BUSINESS_OWNER`, `BRANCH_MANAGER`, `CASHIER`, `STAFF` | Lấy danh sách toàn bộ mặt hàng thuộc tenant. |
| `GET` | `/api/v1/catalog/items/{id}` | `BUSINESS_OWNER`, `BRANCH_MANAGER`, `CASHIER`, `STAFF` | Lấy chi tiết mặt hàng theo ID. Trả 404 nếu không tìm thấy. |
| `POST` | `/api/v1/catalog/items` | `BUSINESS_OWNER` | Tạo mới mặt hàng/dịch vụ (201 Created). Trả 409 nếu trùng mã code. |
| `PUT` | `/api/v1/catalog/items/{id}` | `BUSINESS_OWNER` | Cập nhật thông tin mặt hàng. |
| `DELETE` | `/api/v1/catalog/items/{id}` | `BUSINESS_OWNER` | Ngưng hoạt động (deactivate) mặt hàng (204 No Content). |
| `DELETE` | `/api/v1/catalog/items/{id}/permanent` | `BUSINESS_OWNER` | Xóa vĩnh viễn mặt hàng chưa được tham chiếu trong đơn hàng (204); trả 409 nếu đã có lịch sử đơn hàng, 404 nếu không thuộc tenant. |

**Schema CatalogItemRequest:**
```json
{
  "code": "TRA_DAO",
  "name": "Trà đào cam sả",
  "category": "Trà & Giải khát",
  "unit": "ly",
  "basePrice": 45000.00,
  "itemType": "PRODUCT",
  "isActive": true
}
```

### 2.3. Phân hệ Quản lý Tài nguyên Vận hành (Operational Resources)
- Base URL: `/api/v1/resources`
- Client: `frontend/src/modules/resources/resourcesApi.ts`

| Method | Endpoint | Quyền hạn (Roles) | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/resources?branchId={id}&status={status}&resourceType={type}` | `BUSINESS_OWNER`, `BRANCH_MANAGER`, `CASHIER`, `STAFF` | Lấy danh sách bàn/phòng theo chi nhánh kèm bộ lọc. |
| `GET` | `/api/v1/resources/{id}` | `BUSINESS_OWNER`, `BRANCH_MANAGER`, `CASHIER`, `STAFF` | Lấy chi tiết tài nguyên theo ID. Trả 404 nếu ngoài quyền chi nhánh. |
| `POST` | `/api/v1/resources` | `BUSINESS_OWNER`, `BRANCH_MANAGER` | Tạo mới bàn ăn / bàn bi-a / phòng karaoke (201 Created). |
| `PUT` | `/api/v1/resources/{id}` | `BUSINESS_OWNER`, `BRANCH_MANAGER` | Cập nhật tên, sức chứa, trạng thái. Trả 409 nếu bàn đang phục vụ. |
| `DELETE` | `/api/v1/resources/{id}` | `BUSINESS_OWNER`, `BRANCH_MANAGER` | Xóa tài nguyên (204 No Content). Trả 409 nếu đã phát sinh phiên hoặc đơn hàng. |

**Schema ResourceRequest:**
```json
{
  "branchId": "b2222222-2222-2222-2222-222222222222",
  "code": "BIA-01",
  "name": "Bàn Bi-a Lỗ 01",
  "resourceType": "TABLE_BILLIARDS",
  "capacity": 4,
  "status": "AVAILABLE"
}
```

### 2.4. Phân hệ Bán hàng POS & Đơn hàng (Orders & Payments)
- Base URL: `/api/v1/orders`
- Client: `frontend/src/modules/orders/ordersApi.ts`

| Method | Endpoint | Quyền hạn (Roles) | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/orders?branchId={id}&status={status}` | `BUSINESS_OWNER`, `BRANCH_MANAGER`, `CASHIER`, `STAFF` | Danh sách đơn hàng chi nhánh. |
| `GET` | `/api/v1/orders/{id}` | `BUSINESS_OWNER`, `BRANCH_MANAGER`, `CASHIER`, `STAFF` | Chi tiết đơn hàng kèm các món đã order. |
| `POST` | `/api/v1/orders` | `BUSINESS_OWNER`, `BRANCH_MANAGER`, `CASHIER`, `STAFF` | Tạo đơn mới tại bàn hoặc mang đi. |
| `POST` | `/api/v1/orders/{id}/items` | `BUSINESS_OWNER`, `BRANCH_MANAGER`, `CASHIER`, `STAFF` | Thêm món/dịch vụ vào đơn (snapshot đơn giá tại thời điểm order). |
| `PATCH` | `/api/v1/orders/{id}/items/{itemId}` | `CASHIER`, `BRANCH_MANAGER`, `BUSINESS_OWNER` | Cập nhật số lượng món. |
| `DELETE` | `/api/v1/orders/{id}/items/{itemId}` | `CASHIER`, `BRANCH_MANAGER`, `BUSINESS_OWNER` | Xóa món khỏi đơn khi đơn còn `OPEN`. |
| `POST` | `/api/v1/orders/{id}/checkout` | `CASHIER`, `BRANCH_MANAGER`, `BUSINESS_OWNER` | Chốt đơn chuyển sang `PENDING_PAYMENT`. |
| `POST` | `/api/v1/orders/{id}/payments` | `CASHIER`, `BRANCH_MANAGER`, `BUSINESS_OWNER` | Ghi nhận thanh toán (`Idempotency-Key` bảo vệ chống trùng tiền). |
| `POST` | `/api/v1/orders/{id}/cancel` | `BRANCH_MANAGER`, `BUSINESS_OWNER` | Hủy đơn hàng kèm lý do hủy. |

Đơn trả thêm `payableAmount` là tổng làm tròn lên đến đồng nguyên và `roundingAdjustment` là phần chênh lệch. Khi thanh toán, `amountPaid` phải bằng `payableAmount`; đơn giá, tiền món và tiền giờ giữ nguyên. Đơn đã hoàn tất trước thay đổi giữ nguyên số tiền lịch sử.

Với đơn gắn phiên, `GET /api/v1/sessions/{id}` trả `elapsedSeconds` theo thời gian bắt đầu/kết thúc của máy chủ; trường này là null khi phiên chưa kết thúc. Giá và quy tắc lúc mở nằm trong `pricingSnapshot`.

`POST /api/v1/sessions/start` yêu cầu `resourceId` và `pricingPolicyId`, cùng `branchId` của chi nhánh. Bảng giá phải đang hoạt động, tính theo thời gian và thuộc doanh nghiệp của người dùng. Máy chủ lưu snapshot giá vào phiên; bảng giá gắn với bàn/phòng trước đây không quyết định giá của phiên mới.

---

## 3. Dữ Liệu Khởi Tạo Mẫu Nghiệp Vụ (Seed Data Fixtures)

Dữ liệu seed V6 được nạp qua Flyway: [V6__seed_demo_data.sql](../backend/src/main/resources/db/migration/V6__seed_demo_data.sql). Bộ dữ liệu demo mở rộng được chạy thủ công theo [hướng dẫn seed](../backend/scripts/SEED_GUIDE.md).

### 3.1. Tenants & Chi Nhánh
1. **Quán Ẩm thực F&B: Phở & Cafe Phố Cổ**
   - Tenant ID: `11111111-1111-1111-1111-111111111111`
   - Chi nhánh Hoàn Kiếm: `b1111111-1111-1111-1111-111111111111` (`CN-01`)
2. **Dịch vụ Giải trí: CLB Bi-a Hoàng Gia**
   - Tenant ID: `22222222-2222-2222-2222-222222222222`
   - Chi nhánh Cầu Giấy: `b2222222-2222-2222-2222-222222222222` (`CN-01`)

### 3.2. Tài Khoản Đăng Nhập Mẫu
- **Quản trị viên / Chủ kinh doanh (`ROLE_BUSINESS_OWNER`, `ROLE_SYSTEM_ADMIN`):**
  - Username: `admin` | Password: `Password123!`
- **Thu ngân giải trí (`ROLE_CASHIER`):**
  - Username: `cashier_billiards` | Password: `Password123!`

### 3.3. Bảng Giá Thời Gian (Pricing Policies)
- `p1111111-1111-1111-1111-111111111111`: Bảng giá Bi-a Tiêu chuẩn (60.000 đ/giờ, block 60p, min 15p, CEILING).
- `p2222222-2222-2222-2222-222222222222`: Bảng giá Karaoke VIP (180.000 đ/giờ, block 60p, min 30p, CEILING).

### 3.4. Mặt Hàng Danh Mục (Catalog Fixtures)
- **F&B:**
  - `PHO_BO`: Phở bò tái nạm - 55.000 đ (`bát`)
  - `CAFE_SUA`: Cà phê sữa đá - 35.000 đ (`ly`)
  - `TRA_DAO`: Trà đào cam sả - 45.000 đ (`ly`)
  - `NUOC_SUOI`: Nước suối tinh khiết - 15.000 đ (`chai`)
- **Giải trí (Bi-a / Karaoke):**
  - `REDBULL`: Nước ngọt tăng lực Redbull - 25.000 đ (`lon`)
  - `SNACK_KHOAI`: Khoai tây chiên giòn - 45.000 đ (`đĩa`)
  - `KHAN_LANH`: Khăn lạnh thơm - 5.000 đ (`chiếc`)

### 3.5. Tài Nguyên Vận Hành (Resource Fixtures)
- **F&B:** Bàn ăn `BAN-01`, `BAN-02`, `BAN-03` (`TABLE_FNB`, sức chứa 4 - 6).
- **Giải trí:** Bàn bi-a lỗ `BIA-01`, `BIA-02` (`TABLE_BILLIARDS`) & Phòng Karaoke Sapphire `KARA-VIP1` (`ROOM_KARAOKE`, sức chứa 12).
