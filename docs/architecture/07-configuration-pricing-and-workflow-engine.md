# 07. Động Cơ Cấu Hình, Định Giá & Máy Trạng Thái (Config, Pricing & FSM Engine)

> Cập nhật 06/12/2026: với bi-a/karaoke, bảng giá được chọn lúc mở phiên và snapshot vào phiên. Giao diện bảng giá theo giờ hiện hỗ trợ tính tỷ lệ theo giây (`PRORATED`); các ví dụ block/`CEILING` bên dưới là các chế độ hoặc thiết kế cũ, không mặc định áp dụng cho mọi phiên. Đối chiếu `SessionService` và `TimeBasedPricingStrategy` khi triển khai.

---

## 1. Bản Chất Động Cơ Cấu Hình Cấp Độ 2 (Level 2 Bounded Engine)

Khác với các hệ thống No-code/PaaS cho phép lập trình viên kéo thả script tùy ý, Động cơ Cấu hình của hệ thống hoạt động theo nguyên lý **Tùy Biến Có Ranh Giới (Bounded Customization)**:
* **Tập hữu hạn có kiểm soát:** Toàn bộ các loại tài nguyên, chiến lược định giá, sự kiện kích hoạt và hành động hệ thống đều là danh mục hữu hạn (Finite Whitelist) được hiện thực hóa và kiểm thử nghiêm ngặt trong mã nguồn Java.
* **Cấu hình khai báo (Declarative JSON/Schema):** Doanh nghiệp cấu hình cách thức vận hành bằng cách lựa chọn, bật/tắt và thiết lập tham số cho các thành phần có sẵn thông qua API mà không cần biên dịch lại mã nguồn (`Zero Recompilation`).
* **Không thực thi mã động:** Tuyệt đối không hỗ trợ Dynamic Class Loading, JavaScript, Python, Groovy hay raw SQL từ phía người dùng.

---

## 2. Lược Đồ Cấu Hình & Mẫu Ngành (Industry Templates)

Hệ thống cung cấp sẵn các Mẫu Ngành (Industry Templates) giúp doanh nghiệp khởi tạo cấu hình chuẩn chỉ trong 1 thao tác:

**Quyết định nghiệp vụ 15/11/2026:** mỗi tenant thí điểm chọn một trong ba ngành F&B, bi-a hoặc karaoke; template phải tương ứng với ngành của tenant và không kết hợp các loại tài nguyên khác ngành. Bật/tắt module hoặc chọn giá chỉ trong giới hạn ngành đó. Backend đã kiểm tra ngành khi ghi và kích hoạt cấu hình; UI cấu hình giới hạn mẫu theo ngành. Cấu hình nhiều loại có thể đã tồn tại và không được âm thầm xóa. Danh mục món dùng chung, khách sạn để mở rộng sau. Xem [phạm vi](01-project-scope-and-requirements.md#13-làm-rõ-đa-ngành-quyết-định-ngày-15112026).

```mermaid
graph TD
    Template["Industry Template\n(FNB_RESTAURANT / ENTERTAINMENT_BILLIARDS / ENTERTAINMENT_KARAOKE)"]
    TenantConfig["Tenant Configuration\n(Active Version: v1.0.0)"]
    
    Template -->|Clone & Apply| TenantConfig
    TenantConfig --> Modules["Enabled Modules\n- SESSION: true/false\n- CATALOG: true\n- ORDERS: true"]
    TenantConfig --> Resources["Resource Types\n- TABLE_FNB\n- TABLE_BILLIARDS\n- ROOM_KARAOKE"]
    TenantConfig --> Pricing["Pricing Rules\n- Unit: 60m\n- Rounding: CEILING"]
    TenantConfig --> FSM["FSM Transitions\n- Allowed transitions\n- Whitelisted actions"]
```

### 2.1. Cấu trúc JSON Schema cấu hình Tenant

Schema bên dưới là thiết kế tham khảo, không phải hợp đồng request hiện hành; xem [Configuration API](configuration-api.md) cho payload và hành vi đã triển khai.
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "TenantConfiguration",
  "type": "object",
  "required": ["version", "industryType", "enabledModules", "resourceTypes", "pricingStrategies"],
  "properties": {
    "version": { "type": "string", "pattern": "^v[0-9]+\\.[0-9]+$" },
    "industryType": { "type": "string", "enum": ["FNB_RESTAURANT", "ENTERTAINMENT_BILLIARDS", "ENTERTAINMENT_KARAOKE"] },
    "enabledModules": {
      "type": "object",
      "properties": {
        "moduleCatalog": { "type": "boolean" },
        "moduleResources": { "type": "boolean" },
        "moduleSessions": { "type": "boolean" },
        "moduleOrders": { "type": "boolean" },
        "modulePayments": { "type": "boolean" }
      },
      "required": ["moduleCatalog", "moduleResources", "moduleOrders", "modulePayments"]
    },
    "resourceTypes": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "code": { "type": "string" },
          "name": { "type": "string" },
          "supportsSession": { "type": "boolean" },
          "defaultPricingPolicyId": { "type": "string", "format": "uuid" }
        },
        "required": ["code", "name", "supportsSession"]
      }
    }
  }
}
```

---

## 3. Chiến Lược & Thuật Toán Định Giá (Pricing Strategies)

Hệ thống thiết kế theo mẫu **Strategy Pattern** giúp mở rộng linh hoạt nhưng tính toán hoàn toàn tất định (Deterministic).

```mermaid
classDiagram
    class PricingStrategy {
        <<interface>>
        +calculateCharge(PricingCalculationContext ctx) Money
        +getStrategyType() PricingStrategyType
    }

    class FixedPriceStrategy {
        +calculateCharge(PricingCalculationContext ctx) Money
    }

    class TimeBasedPricingStrategy {
        +calculateCharge(PricingCalculationContext ctx) Money
    }

    PricingStrategy <|.. FixedPriceStrategy : implements
    PricingStrategy <|.. TimeBasedPricingStrategy : implements
```

### 3.1. Chiến lược Định giá Cố định (`FIXED_PRICE`)
* **Phạm vi:** Áp dụng cho các sản phẩm, đồ ăn, nước uống và dịch vụ mua đứt.
* **Công thức:**
  $$\text{ItemTotal} = \text{UnitPriceSnapshot} \times \text{Quantity}$$
  $$\text{Subtotal} = \sum \text{ItemTotal}$$

### 3.2. Chiến lược Định giá Theo Thời Gian (`TIME_BASED`)
* **Phạm vi:** Áp dụng cho phiên thuê bàn bi-a, phòng karaoke.
* **Tham số cấu hình:**
  * `ratePerUnit`: Đơn giá trên mỗi đơn vị thời gian (vd: 60.000 VNĐ / giờ).
  * `unitDurationMinutes`: Độ dài của một đơn vị block (vd: 60 phút, hoặc 15 phút).
  * `minimumDurationMinutes`: Thời gian tính cước tối thiểu (vd: 15 phút; nếu chơi 8 phút vẫn tính bằng 15 phút).
  * `roundingMode`: Chế độ làm tròn block (`CEILING`: làm tròn lên, `FLOOR`: làm tròn xuống, `HALF_UP`: làm tròn số học).

* **Công thức toán học chuẩn tắc:**
  1. Xác định thời lượng thực tế:
     $$\text{actualMinutes} = \text{ChronoUnit.MINUTES.between}(startTime, endTime)$$
  2. Áp dụng thời gian tối thiểu:
     $$\text{billedMinutes} = \max(\text{actualMinutes}, \text{minimumDurationMinutes})$$
  3. Tính số block cước theo chế độ làm tròn:
     * Với chế độ `CEILING` (phổ biến nhất ngành giải trí):
       $$\text{billedUnits} = \lceil \frac{\text{billedMinutes}}{\text{unitDurationMinutes}} \rceil$$
     * Với chế độ cước chi li theo phút: `unitDurationMinutes = 1`.
  4. Tính tổng cước thời gian (`timeCharge`):
     $$\text{timeCharge} = \text{billedUnits} \times \text{ratePerUnit}$$

* **Ví dụ đối chiếu cụ thể:**
  * Bàn Bida giá 60.000đ/giờ (`unitDurationMinutes = 60`, `ratePerUnit = 60000`, `minimumDurationMinutes = 15`, `roundingMode = CEILING`).
  * Khách chơi từ 13:00 đến 14:15 -> `actualMinutes = 75 phút`.
  * `billedUnits = ceil(75 / 60) = 2 blocks`.
  * `timeCharge = 2 * 60.000 = 120.000đ`.
  * (Nếu dùng chính sách tính theo phút thực tế: $75 \times (60.000 / 60) = 75.000đ$). Cả 2 cách đều cấu hình được dễ dàng!

---

## 4. Máy Trạng Thái Bị Chặn (Bounded FSM Engine)

### 4.1. Danh mục Thành phần Hợp lệ (Whitelisted Components)
Hệ thống chỉ chấp nhận cấu hình chuyển đổi trạng thái nếu các thành phần thuộc danh sách hỗ trợ chính thức:

* **Danh mục Trạng thái (Supported States):**
  * Resource: `AVAILABLE`, `OCCUPIED`, `MAINTENANCE`, `RESERVED`.
  * Session: `ACTIVE`, `COMPLETED`, `CANCELLED`.
  * Order: `OPEN`, `PENDING_PAYMENT`, `COMPLETED`, `CANCELLED`.
* **Danh mục Điều kiện (Supported Guards):**
  * `RESOURCE_AVAILABLE`: Bàn/phòng đang trống.
  * `ORDER_HAS_ITEMS_OR_CHARGE`: Đơn hàng có ít nhất 1 món hoặc có phát sinh cước giờ.
  * `SESSION_NOT_EXPIRED`: Phiên chưa bị đóng.
  * `PAYMENT_EXACT_AMOUNT`: Tiền thanh toán đủ hoặc lớn hơn tổng tiền đơn.
* **Danh mục Hành động Gắn sẵn (Supported Actions):**
  * `OCCUPY_RESOURCE`: Chuyển bàn sang có người.
  * `RELEASE_RESOURCE`: Trả bàn về trạng thái trống.
  * `CREATE_LINKED_ORDER`: Tự động tạo đơn hàng mở kèm theo.
  * `CALCULATE_TIME_CHARGE`: Tính cước giờ theo công thức `TIME_BASED`.
  * `SNAPSHOT_ORDER_PRICES`: Khóa giá các món trong đơn hàng.
  * `RECORD_PAYMENT_TRANSACTION`: Lưu bản ghi thanh toán thành công.

---

## 5. Quy Trình Xác Thực, Kích Hoạt & Thu Hồi Cấu Hình (Activation Lifecycle)

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Tạo bản nháp mới
    DRAFT --> VALIDATING : Yêu cầu kích hoạt (ACTIVATE)
    VALIDATING --> DRAFT : Xác thực thất bại (Báo lỗi vi phạm)
    VALIDATING --> ACTIVE : Xác thực thành công (Atomic Activation)
    ACTIVE --> ARCHIVED : Có bản cấu hình mới thay thế
    ACTIVE --> ACTIVE : Áp dụng cho các giao dịch mới
```

### 5.1. Bộ Quy tắc Xác thực Cấu hình Nghiệp vụ (Validation Rules)
Trước khi một cấu hình được chuyển sang `ACTIVE`, hệ thống kích hoạt `ConfigurationValidator`:
1. **Kiểm tra đồ thị trạng thái (No Deadlock / Unreachable States):** Đảm bảo mọi trạng thái đều có đường đi dẫn tới trạng thái kết thúc (`COMPLETED` hoặc `CANCELLED`).
2. **Kiểm tra xung đột chính sách giá:** Mọi loại tài nguyên có `supportsSession = true` bắt buộc phải trỏ đến một `PricingPolicy` hợp lệ đang hoạt động (`is_active = true`).
3. **Kiểm tra tính nhất quán module:** Nếu `moduleSessions = false` thì không được cấu hình tài nguyên loại `TABLE_BILLIARDS` hoặc `ROOM_KARAOKE`.

### 5.2. Kích hoạt Nguyên tử & An toàn Giao dịch Đang Chạy (Runtime Isolation)
* **Nguyên tắc bất biến:** **Không làm gián đoạn các giao dịch đang diễn ra.**
* Khi bản cấu hình `v2.0` được kích hoạt:
  * Các đơn hàng và phiên đang mở (`IN_PROGRESS` / `OPEN`) tiếp tục tham chiếu đến snapshot của phiên bản cấu hình lúc chúng được tạo (`v1.0`).
  * Toàn bộ các phiên và đơn hàng được tạo mới sau thời điểm kích hoạt sẽ tự động nhận phiên bản `v2.0`.
* **Thu hồi (Rollback):** Chủ doanh nghiệp có thể kích hoạt lại phiên bản cũ bất kỳ lúc nào nếu phiên bản đó vẫn thỏa mãn tính toàn vẹn dữ liệu.
