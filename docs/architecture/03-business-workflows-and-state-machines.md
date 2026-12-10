# 03. Quy Trình Nghiệp Vụ & Máy Trạng Thái (Workflows & State Machines)

> Cập nhật 10/12/2026: bảng chuyển trạng thái bên dưới là tài liệu thiết kế; đối chiếu service, enum và test trước khi kết luận từng guard. F&B dùng đơn theo bàn; bi-a/karaoke chọn giá khi mở phiên. `PENDING_PAYMENT` là trạng thái đơn, không phải trạng thái Resource. Code đã có chuyển bàn F&B và chuyển phiên bi-a/karaoke, với nhiều phiên kế tiếp cùng một đơn khi chuyển tài nguyên; xem `OrderService.transferTable` và `SessionService.transferSession`.

---

## 1. Tổng Quan Về Kiến Trúc Máy Trạng Thái (State Machine Architecture)

Nhằm đảm bảo tính tin cậy tuyệt đối và loại bỏ các lỗi chuyển trạng thái phi lý (Invalid State Transitions), nền tảng sử dụng kiến trúc **Máy Trạng Thái Hữu Hạn Bị Chặn (Bounded Finite State Machine - FSM)** với các nguyên tắc:
1. **Chuyển dịch trạng thái có chủ quyền (Deterministic Transitions):** Mọi chuyển dịch phải được định nghĩa rõ ràng qua bảng ma trận chuyển đổi: Trạng thái nguồn (`from_state`), Sự kiện kích hoạt (`event`), Điều kiện kiểm tra (`guard`), Trạng thái đích (`to_state`), và Hành động kèm theo (`action`).
2. **Kiểm tra điều kiện trước (Pre-condition Guards):** Nếu điều kiện nghiệp vụ không thỏa mãn (ví dụ: Đơn hàng rỗng không thể thanh toán), FSM sẽ ném lỗi `IllegalStateTransitionException` và rollback toàn bộ transaction.
3. **Hiệu ứng phụ độc lập (Side-effects via Hooks):** Các tác vụ phát sinh (như giải phóng bàn, gửi sự kiện thông báo) được thực thi trong cùng transaction hoặc qua cơ chế Domain Event Listener.

---

## 2. Vòng Đời & Máy Trạng Thái Tài Nguyên (Resource State Machine)

### 2.1. Sơ đồ trạng thái tài nguyên
```mermaid
stateDiagram-v2
    [*] --> AVAILABLE : Khởi tạo tài nguyên
    AVAILABLE --> OCCUPIED : START_SESSION / ASSIGN_ORDER
    OCCUPIED --> AVAILABLE : END_SESSION / ORDER_COMPLETED
    AVAILABLE --> MAINTENANCE : MARK_MAINTENANCE
    MAINTENANCE --> AVAILABLE : REPAIR_COMPLETED
    AVAILABLE --> RESERVED : RESERVE_RESOURCE
    RESERVED --> OCCUPIED : CHECK_IN
    RESERVED --> AVAILABLE : CANCEL_RESERVATION
```

### 2.2. Ma trận chuyển đổi trạng thái tài nguyên

| Trạng Thái Ban Đầu | Sự Kiện (Event) | Vai Trò Cho Phép | Điều Kiện (Guards) | Trạng Thái Đích | Hành Động Kèm Theo (Actions) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AVAILABLE` | `START_SESSION` | Cashier, Manager | Tài nguyên thuộc chi nhánh người dùng; Không có session active | `OCCUPIED` | Gán `currentSessionId`; Kích hoạt mở phiên |
| `AVAILABLE` | `ASSIGN_ORDER` | Cashier, Staff | Tài nguyên F&B; Không có order open | `OCCUPIED` | Gán `currentOrderId` |
| `OCCUPIED` | `RELEASE_RESOURCE`| Cashier, Manager | Session đã kết thúc; Order đã hoàn tất/hủy | `AVAILABLE` | Reset `currentSessionId` = null |
| `AVAILABLE` | `SET_MAINTENANCE` | Manager | Không có đơn/phiên gắn liền | `MAINTENANCE` | Ghi nhận lý do bảo trì |
| `MAINTENANCE` | `SET_AVAILABLE` | Manager | Đã hoàn tất sửa chữa/vệ sinh | `AVAILABLE` | Đưa vào phục vụ trở lại |

---

## 3. Vòng Đời & Máy Trạng Thái Phiên (Session State Machine)

Áp dụng cho nghiệp vụ Dịch vụ Giải trí (Bi-a / Karaoke).

### 3.1. Sơ đồ trạng thái phiên
```mermaid
stateDiagram-v2
    [*] --> ACTIVE : START_SESSION
    ACTIVE --> COMPLETED : END_SESSION (Tính cước giờ & chốt Order)
    ACTIVE --> CANCELLED : CANCEL_SESSION (Hủy do nhầm lẫn)
    COMPLETED --> [*]
    CANCELLED --> [*]
```

### 3.2. Ma trận chuyển đổi trạng thái phiên

| Trạng Thái Ban Đầu | Sự Kiện (Event) | Vai Trò Cho Phép | Điều Kiện (Guards) | Trạng Thái Đích | Hành Động Kèm Theo (Actions) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[None]` | `START_SESSION` | Staff, Cashier | Tài nguyên ở trạng thái `AVAILABLE` | `ACTIVE` | 1. Lưu `start_time` (Server clock)<br>2. Tạo 1 `Order` mở (`status = OPEN`)<br>3. Chuyển tài nguyên sang `OCCUPIED` |
| `ACTIVE` | `END_SESSION` | Staff, Cashier | Phiên đang chạy (`ACTIVE`); Thời gian kết thúc >= thời gian bắt đầu | `COMPLETED` | 1. Lưu `end_time` (Server clock)<br>2. Tính `time_charge` theo PricingPolicy<br>3. Thêm cước giờ vào Order liên kết<br>4. Chuyển Order sang `PENDING_PAYMENT` |
| `ACTIVE` | `CANCEL_SESSION` | Manager, Owner | Phiên chưa phát sinh thanh toán; Order chưa có món đã chế biến/sử dụng | `CANCELLED` | 1. Hủy Order liên kết<br>2. Giải phóng tài nguyên về `AVAILABLE`<br>3. Ghi log lý do hủy |

---

## 4. Vòng Đời & Máy Trạng Thái Đơn Hàng (Order State Machine)

Áp dụng cho toàn bộ hoạt động thương mại của cả F&B và Dịch vụ Giải trí.

### 4.1. Sơ đồ trạng thái đơn hàng
```mermaid
stateDiagram-v2
    [*] --> OPEN : CREATE_ORDER
    OPEN --> OPEN : ADD_ITEM / REMOVE_ITEM / UPDATE_QTY
    OPEN --> PENDING_PAYMENT : REQUEST_CHECKOUT / END_SESSION
    PENDING_PAYMENT --> COMPLETED : RECORD_PAYMENT_SUCCESS
    PENDING_PAYMENT --> OPEN : REOPEN_ORDER (Chỉnh sửa bổ sung)
    OPEN --> CANCELLED : CANCEL_ORDER
    PENDING_PAYMENT --> CANCELLED : CANCEL_ORDER (Quản lý duyệt)
    COMPLETED --> [*]
    CANCELLED --> [*]
```

### 4.2. Ma trận chuyển đổi trạng thái đơn hàng

| Trạng Thái Ban Đầu | Sự Kiện (Event) | Vai Trò Cho Phép | Điều Kiện (Guards) | Trạng Thái Đích | Hành Động Kèm Theo (Actions) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `[None]` | `CREATE_ORDER` | Staff, Cashier | Chi nhánh hợp lệ; Tài nguyên hợp lệ (nếu có) | `OPEN` | Sinh mã đơn hàng (`order_number`); Khởi tạo tổng tiền = 0 |
| `OPEN` | `MODIFY_ITEMS` | Staff, Cashier | Số lượng > 0; Mặt hàng đang active trong Catalog | `OPEN` | Tạo snapshot giá món; Tính lại `subtotal` và `totalAmount` |
| `OPEN` | `CHECKOUT_REQUEST`| Staff, Cashier | Đơn hàng có ít nhất 1 món HOẶC có cước giờ (`time_charge > 0`) | `PENDING_PAYMENT` | Khóa chỉnh sửa món; Chuẩn bị bản ghi thanh toán |
| `PENDING_PAYMENT` | `PAYMENT_SUCCESS`| Cashier | Số tiền thanh toán khớp với `totalAmount`; Idempotency Key hợp lệ | `COMPLETED` | 1. Ghi nhận `PaymentRecord`<br>2. Giải phóng tài nguyên về `AVAILABLE`<br>3. Bắn sự kiện hoàn tất đơn hàng |
| `PENDING_PAYMENT` | `REOPEN` | Cashier, Manager | Khách muốn gọi thêm món trước khi trả tiền | `OPEN` | Mở lại đơn để thêm món; Tính lại tổng tiền |
| `OPEN` / `PENDING` | `CANCEL_ORDER` | Manager, Owner | Đơn hàng chưa có giao dịch thanh toán thành công | `CANCELLED` | Giải phóng tài nguyên; Ghi log hủy đơn |

---

## 5. Vòng Đời Thanh Toán Mô Phỏng (Simulated Payment Lifecycle)

```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Thu ngân (Cashier)
    participant API as Order & Payment API
    participant OrderService as Order Domain Service
    participant PayService as Payment Simulation Service
    participant ResourceService as Resource Service
    participant DB as PostgreSQL (OLTP)

    Cashier->>API: POST /api/v1/orders/{id}/payments (Idempotency-Key, Method, Amount)
    API->>PayService: processPayment(orderId, request, idempotencyKey)
    PayService->>DB: Kiểm tra Idempotency-Key
    alt Yêu cầu đã được xử lý thành công trước đó (Duplicate)
        DB-->>PayService: Trả về kết quả giao dịch cũ
        PayService-->>API: Trả về kết quả cũ (HTTP 200 OK)
    else Yêu cầu mới hợp lệ
        PayService->>OrderService: getAndLockOrderForPayment(orderId)
        OrderService->>DB: SELECT * FROM orders WHERE id = ? FOR UPDATE
        DB-->>OrderService: Order entity (status = PENDING_PAYMENT)
        OrderService->>PayService: Validate amount >= order.totalAmount
        PayService->>DB: INSERT INTO payment_records (status = 'SUCCESS')
        OrderService->>DB: UPDATE orders SET status = 'COMPLETED'
        opt Đơn hàng có gắn tài nguyên
            OrderService->>ResourceService: releaseResource(resourceId)
            ResourceService->>DB: UPDATE resources SET status = 'AVAILABLE', current_session_id = NULL
        end
        PayService-->>API: PaymentResponse (SUCCESS, transactionRef)
        API-->>Cashier: HTTP 200 OK
    end
```

---

## 6. Xử Lý Các Kịch Bản Xung Đột & Tương Tranh (Concurrency Scenarios)

### 6.1. Hai nhân viên cùng bấm "Mở phiên" trên một bàn bi-a (Double Start Session Race Condition)
* **Vấn đề:** Hai thu ngân đồng thời gửi yêu cầu mở bàn Bida 01 trong cùng 1 tích tắc.
* **Cơ chế phòng thủ đa tầng:**
  1. **Tầng Ứng dụng (Application Lock):** Sử dụng `SELECT ... FOR UPDATE` trên bảng `operational_resources` trước khi khởi tạo Session. Tiến trình thứ hai sẽ phải chờ hoặc bị fail ngay khi kiểm tra `resource.status == OCCUPIED`.
  2. **Tầng Cơ sở Dữ liệu (Database Invariant):** Áp dụng Partial Unique Index trên bảng `sessions`:
     ```sql
     CREATE UNIQUE INDEX uq_active_resource_session 
     ON sessions (resource_id) 
     WHERE status = 'ACTIVE';
     ```
  3. **Kết quả:** Tiến trình thứ nhất tạo phiên thành công (HTTP 201 Created). Tiến trình thứ hai vi phạm ràng buộc Unique Index -> Ném lỗi `DataIntegrityViolationException` -> Backend bắt lỗi và trả về **HTTP 409 Conflict** với thông điệp: *"Tài nguyên này hiện đã có phiên đang hoạt động"*.

### 6.2. Thay đổi giá trong Danh mục khi Đơn hàng đang mở
* **Vấn đề:** Quản lý thay đổi giá "Bia Heineken" từ 25.000đ lên 30.000đ trong khi khách tại Bàn 03 đang uống và đơn chưa thanh toán.
* **Xử lý:** Nhờ cơ chế **Price Snapshot** tại bảng `order_items`, đơn hàng của Bàn 03 vẫn giữ nguyên giá 25.000đ. Chỉ các đơn hàng mới hoặc món được thêm vào sau thời điểm đổi giá mới áp dụng giá 30.000đ.

### 6.3. Thay đổi cấu hình giá giờ khi Phiên Bi-a đang chạy
* **Vấn đề:** Chủ quán cập nhật giá bàn Bi-a từ 60.000đ/h lên 80.000đ/h lúc 14:00. Bàn 01 mở lúc 13:30 và kết thúc lúc 14:30.
* **Xử lý:** Tại thời điểm mở phiên (`start_session`), `pricing_policy_id` và bản snapshot cấu hình tính cước được lưu trực tiếp vào bảng `sessions`. Khi kết thúc phiên, cước giờ được tính toán dựa trên chính sách giá tại thời điểm mở phiên, bảo vệ quyền lợi của khách hàng và tính nhất quán của giao dịch.
