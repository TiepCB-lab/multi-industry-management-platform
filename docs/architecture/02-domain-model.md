# 02. Mô Hình Miền Nghiệp Vụ (Domain Model)

> Cập nhật 06/12/2026: mô hình dưới đây bao gồm khái niệm thiết kế; các lớp/value object nêu trong tài liệu không mặc định tương ứng một-một với source. F17 bổ sung khu vực có ID ổn định và sơ đồ trình bày theo tenant/chi nhánh; sơ đồ không sở hữu đơn, phiên hay thanh toán. Xem [F17](12-resource-floor-plans.md).

---

## 1. Từ Điển Thuật Ngữ Nghiệp Vụ (Domain Glossary)

| Thuật Ngữ (Term) | Tên Tiếng Việt | Định Nghĩa & Phạm Vi |
| :--- | :--- | :--- |
| **Tenant** | Doanh nghiệp / Khách hàng | Đơn vị pháp nhân/kinh doanh sử dụng nền tảng. Là ranh giới cách ly dữ liệu cao nhất (Data Isolation Boundary). |
| **Branch** | Chi nhánh / Cửa hàng | Đơn vị vận hành vật lý trực thuộc một Tenant, nơi trực tiếp diễn ra các hoạt động phục vụ khách hàng. |
| **User** | Người dùng | Tài khoản định danh của nhân viên hoặc chủ doanh nghiệp, được gắn với các vai trò (Roles) và phạm vi chi nhánh. |
| **Operational Resource** | Tài nguyên vận hành | Tài sản hoặc năng lực phục vụ vật lý của chi nhánh (Bàn ăn, Bàn bi-a, Phòng karaoke) có trạng thái vận hành. |
| **Catalog Item** | Mặt hàng danh mục | Sản phẩm (đồ ăn, thức uống) hoặc dịch vụ đơn lẻ có thể bán cho khách hàng với đơn giá niêm yết. |
| **Order** | Đơn hàng | Giao dịch thương mại tổng thể ghi nhận nhu cầu tiêu dùng của khách hàng, bao gồm danh sách món và tổng tiền phải trả. |
| **OrderItem** | Dòng hàng | Một mục cụ thể trong đơn hàng, lưu vết số lượng, đơn giá chốt tại thời điểm gọi và thành tiền. |
| **Session** | Phiên sử dụng thời gian | Quá trình chiếm dụng tài nguyên theo thời gian (chỉ áp dụng cho Bi-a/Karaoke), có thời điểm bắt đầu, kết thúc và cước giờ tương ứng. |
| **Session Charge** | Cước phí thời gian | Khoản tiền phát sinh từ việc sử dụng tài nguyên theo thời lượng, được tính toán từ quy tắc định giá (Pricing Policy). |
| **Payment Record** | Bản ghi thanh toán | Giao dịch tài chính mô phỏng ghi nhận việc thanh toán một phần hoặc toàn bộ số tiền của Đơn hàng. |
| **Pricing Policy** | Chính sách giá | Tập hợp quy tắc xác định cách tính tiền cho sản phẩm hoặc tài nguyên theo thời gian (đơn vị block, giờ cao điểm, làm tròn). |
| **Industry Template** | Mẫu cấu hình ngành | Bộ cấu hình chuẩn cho từng ngành nghề (F&B, Bi-a, Karaoke) chứa các module bật sẵn, danh sách tài nguyên và quy trình chuẩn. |

**Quy tắc phạm vi đã chốt:** một tenant thí điểm thuộc một trong ba loại hình: `FNB_RESTAURANT` → `TABLE_FNB`, `ENTERTAINMENT_BILLIARDS` → `TABLE_BILLIARDS`, `ENTERTAINMENT_KARAOKE` → `ROOM_KARAOKE`. Danh mục đồ ăn, thức uống dùng chung giữa các loại hình. Khách sạn chưa thuộc phạm vi. Backend đã bổ sung kiểm tra tại các đường ghi liên quan; frontend giới hạn lựa chọn cấu hình và bàn/phòng theo ngành. Tham chiếu [phạm vi và yêu cầu](01-project-scope-and-requirements.md#13-làm-rõ-đa-ngành-quyết-định-ngày-15112026).

---

## 2. Phân Định Ranh Giới Ngữ Cảnh (Bounded Contexts)

Mô hình miền được phân tách thành 4 Ngữ cảnh giới hạn (Bounded Contexts) rõ rệt, tuân thủ nguyên tắc Modular Monolith:

```mermaid
graph TD
    subgraph CoreContext ["1. Identity & Organization Context"]
        Tenant["Tenant (Aggregate Root)"]
        Branch["Branch"]
        User["User"]
        Role["Role"]
    end

    subgraph OperationContext ["2. Operation & Commercial Context"]
        Resource["Operational Resource"]
        Order["Order (Aggregate Root)"]
        OrderItem["OrderItem"]
        Session["Session (Aggregate Root)"]
        Payment["Payment Record"]
    end

    subgraph CatalogPricingContext ["3. Catalog & Pricing Context"]
        CatalogItem["CatalogItem"]
        PricingPolicy["PricingPolicy"]
        PricingStrategy["PricingStrategy (Strategy Pattern)"]
    end

    subgraph ConfigWorkflowContext ["4. Configuration & State Machine Context"]
        IndustryTemplate["IndustryTemplate"]
        TenantConfig["TenantConfiguration"]
        StateTransition["StateTransitionRule"]
    end

    CoreContext --> OperationContext
    CatalogPricingContext --> OperationContext
    ConfigWorkflowContext --> OperationContext
```

---

## 3. Bản Thể Học Thực Thể & Đối Tượng Giá Trị (Entities & Value Objects)

### 3.1. Các Đối tượng Giá trị (Value Objects)
Các đối tượng bất biến (Immutable), không có danh tính riêng, được so sánh bằng giá trị:

* **`Money`**:
  * Thuộc tính: `BigDecimal amount`, `Currency currency` (mặc định "VND").
  * Ràng buộc: `amount >= 0`, làm tròn 2 chữ số thập phân (`RoundingMode.HALF_UP`).
  * Hành vi: `plus(Money)`, `minus(Money)`, `multiply(long/BigDecimal)`.
* **`TimeWindow`**:
  * Thuộc tính: `OffsetDateTime startTime`, `OffsetDateTime endTime`.
  * Ràng buộc: `startTime <= endTime` (nếu `endTime` khác null).
  * Hành vi: `calculateDurationMinutes()`.
* **`PricingRule`**:
  * Thuộc tính: `int unitDurationMinutes`, `int minimumDurationMinutes`, `RoundingMode roundingMode`, `BigDecimal ratePerUnit`.
* **`TenantBranchScope`**:
  * Thuộc tính: `UUID tenantId`, `UUID branchId`.

### 3.2. Thực thể Gốc & Tập hợp (Aggregate Roots & Entities)

#### A. Phân hệ Tổ chức & Định danh (Identity & Org Module)
1. **`Tenant` (Aggregate Root)**:
   * Thuộc tính: `id`, `name`, `code`, `status` (`ACTIVE`, `SUSPENDED`), `industryType`.
   * Quan hệ: 1 Tenant có nhiều `Branch`, nhiều `User`, 1 `TenantConfiguration`.
2. **`Branch` (Entity)**:
   * Thuộc tính: `id`, `tenantId`, `name`, `code`, `address`, `phone`, `isActive`.
   * Quan hệ: Thuộc về 1 Tenant; sở hữu nhiều `OperationalResource`.
3. **`User` (Aggregate Root)**:
   * Thuộc tính: `id`, `tenantId`, `username`, `passwordHash`, `fullName`, `email`, `status`.
   * Quan hệ: Gắn với danh sách `roles` và phạm vi `branch_ids`.

#### B. Phân hệ Danh mục & Định giá (Catalog & Pricing Module)
1. **`CatalogItem` (Aggregate Root)**:
   * Thuộc tính: `id`, `tenantId`, `code`, `name`, `category`, `unit`, `basePrice` (Money), `itemType` (`PRODUCT`, `SERVICE`), `isActive`.
2. **`PricingPolicy` (Aggregate Root)**:
   * Thuộc tính: `id`, `tenantId`, `name`, `strategyType` (`FIXED_PRICE`, `TIME_BASED`), `pricingRule` (Value Object), `isActive`.

#### C. Phân hệ Vận hành: Tài nguyên, Phiên & Đơn hàng (Operations Module)
1. **`OperationalResource` (Aggregate Root)**:
   * Thuộc tính: `id`, `tenantId`, `branchId`, `name`, `code`, `resourceType` (Bàn F&B, Bàn Bida, Phòng Karaoke), `capacity`, `status` (`AVAILABLE`, `OCCUPIED`, `MAINTENANCE`, `RESERVED`), `currentSessionId` (nullable).
   * Bất biến: Khi `status == OCCUPIED`, `currentSessionId` phải khác null (đối với dịch vụ giải trí). Khi `status == AVAILABLE`, `currentSessionId` phải là null.
2. **`Session` (Aggregate Root)**:
   * Thuộc tính: `id`, `tenantId`, `branchId`, `resourceId`, `orderId`, `timeWindow` (Value Object), `pricingPolicySnapshot`, `timeCharge` (Money), `status` (`ACTIVE`, `COMPLETED`, `CANCELLED`).
   * Bất biến cốt lõi: **Một Resource tại một thời điểm chỉ có tối đa 1 Session ở trạng thái `ACTIVE`**.
3. **`Order` (Aggregate Root)**:
   * Thuộc tính: `id`, `tenantId`, `branchId`, `resourceId` (nullable nếu mang về), `sessionId` (nullable nếu F&B thông thường), `orderNumber`, `items` (List of OrderItem), `subtotal`, `timeCharge`, `taxAmount`, `discountAmount`, `totalAmount`, `status` (`OPEN`, `PENDING_PAYMENT`, `COMPLETED`, `CANCELLED`), `version` (Optimistic Locking).
   * Bất biến: `totalAmount = subtotal + timeCharge + taxAmount - discountAmount`.
4. **`OrderItem` (Entity con thuộc Order)**:
   * Thuộc tính: `id`, `orderId`, `catalogItemId`, `itemCodeSnapshot`, `itemNameSnapshot`, `unitPriceSnapshot` (Money), `quantity`, `totalPrice` (Money).
   * Bất biến: `totalPrice = unitPriceSnapshot * quantity`.
5. **`PaymentRecord` (Entity con thuộc Order)**:
   * Thuộc tính: `id`, `tenantId`, `orderId`, `idempotencyKey`, `paymentMethod` (`CASH`, `CARD`, `TRANSFER`), `amountPaid` (Money), `paymentStatus` (`PENDING`, `SUCCESS`, `FAILED`), `transactionReference`, `recordedAt`.

---

## 4. Sơ Đồ Thực Thể Miền (Domain Class Diagram)

```mermaid
classDiagram
    class Tenant {
        +UUID id
        +String name
        +String industryType
        +Status status
    }

    class Branch {
        +UUID id
        +UUID tenantId
        +String name
        +Boolean isActive
    }

    class OperationalResource {
        +UUID id
        +UUID tenantId
        +UUID branchId
        +String name
        +ResourceType resourceType
        +ResourceStatus status
        +UUID currentSessionId
        +occupy(UUID sessionId)
        +release()
    }

    class Session {
        +UUID id
        +UUID tenantId
        +UUID branchId
        +UUID resourceId
        +UUID orderId
        +OffsetDateTime startTime
        +OffsetDateTime endTime
        +SessionStatus status
        +Money timeCharge
        +endSession(OffsetDateTime end, PricingPolicy policy)
        +cancelSession()
    }

    class Order {
        +UUID id
        +UUID tenantId
        +UUID branchId
        +UUID resourceId
        +UUID sessionId
        +OrderStatus status
        +Money subtotal
        +Money timeCharge
        +Money totalAmount
        +addItem(CatalogItem item, int qty)
        +updateTimeCharge(Money charge)
        +markPendingPayment()
        +completeOrder()
    }

    class OrderItem {
        +UUID id
        +UUID catalogItemId
        +String itemNameSnapshot
        +Money unitPriceSnapshot
        +int quantity
        +Money totalPrice
    }

    class PaymentRecord {
        +UUID id
        +UUID tenantId
        +UUID orderId
        +String idempotencyKey
        +PaymentMethod method
        +Money amountPaid
        +PaymentStatus status
    }

    class CatalogItem {
        +UUID id
        +UUID tenantId
        +String name
        +Money basePrice
        +Boolean isActive
    }

    Tenant "1" --> "*" Branch
    Branch "1" --> "*" OperationalResource
    OperationalResource "1" --> "0..1" Session : manages active
    Session "1" --> "1" Order : creates & links
    Order "1" --> "*" OrderItem : contains
    Order "1" --> "*" PaymentRecord : settled by
    CatalogItem "1" ..> "1" OrderItem : snapshotted into
```

---

## 5. Các Bất Biến Nghiệp Vụ Quan Trọng (Critical Domain Invariants)

1. **Bất biến Độc quyền Phiên (Single Active Session Invariant)**:
   * Một `OperationalResource` không bao giờ được phép có nhiều hơn một `Session` ở trạng thái `ACTIVE`.
   * Cơ chế bảo vệ: 
     - Database Level: Partial Unique Index `(resource_id) WHERE status = 'ACTIVE'`.
     - Application Level: Domain Service kiểm tra trạng thái trước khi phát hành sự kiện mở phiên.

2. **Bất biến Bảo toàn Giá Lịch sử (Historical Price Immutability)**:
   * Khi thêm `CatalogItem` vào `Order`, hệ thống phải sao chụp (Snapshot) `name` và `basePrice` vào `OrderItem`.
   * Bất kỳ sự thay đổi giá nào trong bảng danh mục sau thời điểm đó tuyệt đối không được làm biến động giá trị của các `OrderItem` đã tồn tại.

3. **Bất biến Quyền Hạn Tính Tiền Máy Chủ (Authoritative Server Billing)**:
   * Toàn bộ giá trị `startTime`, `endTime`, `duration`, `timeCharge`, và `totalAmount` chỉ do Domain Service trên máy chủ backend tính toán.
   * Client chỉ gửi chỉ thị nghiệp vụ (vd: "bắt đầu", "kết thúc", "thêm món với số lượng 2"), không bao giờ gửi số tiền cần thu.

4. **Bất biến Đồng bộ Trạng thái Đơn hàng và Phiên (Session-Order Lifecycle Coupling)**:
   * Khi `Session` kết thúc, `timeCharge` bắt buộc phải được tính toán và nạp vào `Order` tương ứng trước khi `Order` được chuyển sang trạng thái chờ thanh toán (`PENDING_PAYMENT`).
   * Không thể hoàn tất đơn hàng (`COMPLETED`) nếu phiên liên kết vẫn đang ở trạng thái `ACTIVE`.

5. **Bất biến Cách ly Đa người thuê (Tenant Isolation Invariant)**:
   * Mọi Aggregate Root khi được truy xuất hoặc cập nhật bắt buộc phải xác thực `tenant_id` khớp với `tenant_id` trong Security Context của người thực hiện.
