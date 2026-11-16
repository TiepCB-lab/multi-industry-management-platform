# 01. Phạm Vi Dự Án Và Đặc Tả Yêu Cầu (Project Scope & Requirements)

---

## 1. Tuyên Bố Tầm Nhìn Sản Phẩm & Bài Toán Nghiệp Vụ

### 1.1. Tầm nhìn sản phẩm (Product Vision)
**Multi-Industry Management Platform** là nền tảng quản lý vận hành dịch vụ tinh gọn, đa ngành dành cho các doanh nghiệp vừa và nhỏ (SMBs). Hệ thống cung cấp một **Lõi Nghiệp Vụ Dùng Chung (Shared Business Core)** vững chắc kết hợp với khả năng **Tùy Biến Có Ranh Giới (Bounded Customization)**, cho phép phục vụ đồng thời các mô hình kinh doanh có quy trình vận hành khác nhau mà không cần viết lại mã nguồn hoặc triển khai các ứng dụng riêng biệt.

### 1.2. Vấn đề cốt lõi (Core Problem)
Các hệ thống quản lý truyền thống thường rơi vào hai thái cực:
1. **Phần mềm đơn ngành phân mảnh (Siloed Applications):** Nhà hàng (F&B) và Quán Bida/Karaoke sử dụng hai phần mềm khác nhau dù chia sẻ đến 70% khái niệm nền tảng (quản lý người dùng, phân quyền, quản lý chi nhánh, danh mục dịch vụ, đơn hàng, thanh toán, báo cáo doanh thu). Điều này gây lãng phí công sức phát triển và bảo trì.
2. **Nền tảng No-code/PaaS vô giới hạn (Over-engineered Platform):** Cố gắng hỗ trợ mọi loại hình doanh nghiệp bằng cách cho phép người dùng tự tạo bảng cơ sở dữ liệu động, chạy script tùy ý (JavaScript/Python/SQL), dẫn đến độ phức tạp khổng lồ, rủi ro bảo mật nghiêm trọng và bất khả thi đối với một nhóm phát triển 2 người trong 1 học kỳ.

**Giải pháp của dự án:** Nằm ở điểm cân bằng tối ưu — **Cấp độ 2: Nền tảng Quản lý Có Cấu hình hóa (Configurable Management Platform)**.

### 1.3. Làm rõ đa ngành (quyết định ngày 15/11/2026)

Đa ngành là một nền tảng dùng chung phục vụ **nhiều doanh nghiệp thuộc các ngành khác nhau**. Trong phạm vi thí điểm, mỗi doanh nghiệp chọn **một** loại hình: nhà hàng/quán ăn, quán bi-a hoặc quán karaoke. Nhà hàng chỉ dùng bàn ăn (`TABLE_FNB`); quán bi-a chỉ dùng bàn bi-a (`TABLE_BILLIARDS`); quán karaoke chỉ dùng phòng karaoke (`ROOM_KARAOKE`). Quán bi-a hoặc karaoke vẫn được bán đồ ăn và thức uống qua danh mục, đơn hàng dùng chung; điều đó không làm doanh nghiệp trở thành nhà hàng. Khách sạn và nghiệp vụ lưu trú để mở rộng sau.

**Trạng thái:** Backend đã bổ sung kiểm tra ngành khi ghi cấu hình, tạo/sửa tài nguyên và mở giao dịch gắn bàn; giao diện cấu hình và bàn/phòng giới hạn lựa chọn theo ngành. Cấu hình hoặc tài nguyên kết hợp đã tồn tại cần được rà soát và xử lý có kiểm soát, không tự xóa hay thay đổi lịch sử giao dịch. Chưa mặc định cho phép đổi ngành của doanh nghiệp đang hoạt động; mọi luồng chuyển đổi cần thiết kế riêng. Xem [Configuration API](configuration-api.md) để biết cách xử lý mã ngành cũ.

---

## 2. Định Vị Cấp Độ Sản Phẩm (Target Product Level: Level 2)

Hệ thống được thiết kế và kiểm soát nghiêm ngặt theo các ranh giới sau:

```
[Level 1: Siloed CRUDs]  <---  [LEVEL 2: CONFIGURABLE PLATFORM]  --->  [Level 3/4: No-Code/PaaS]
- Code riêng cho từng ngành       - Lõi dùng chung (Shared Core)         - Tự tạo schema động
- Trùng lặp logic, DB tách rời   - Cấu hình hóa có ranh giới rõ ràng   - Thực thi arbitrary script
- Khó mở rộng                    - Khả thi cho team 2 người            - Rủi ro bảo mật & vô hạn scope
```

### 2.1. Khả năng hỗ trợ thông qua Cấu hình (In-Scope Configuration)
* Kích hoạt hoặc vô hiệu hóa các phân hệ (modules) theo từng doanh nghiệp (vd: bật/tắt module Session cho F&B).
* Định nghĩa danh sách các loại tài nguyên vận hành hợp lệ (vd: Bàn ăn, Bàn Bida lỗ, Phòng Karaoke VIP).
* Lựa chọn chiến lược định giá (Pricing Strategy) từ tập có sẵn: `FIXED_PRICE` (theo món/dịch vụ) và `TIME_BASED` (theo thời lượng sử dụng tài nguyên).
* Thiết lập các tham số tính cước thời gian: đơn vị block (phút), thời gian tính tối thiểu (minimum duration), quy tắc làm tròn (rounding mode: CEILING, FLOOR, HALF_UP).
* Lựa chọn template quy trình và ma trận chuyển trạng thái (Finite State Machine) hợp lệ.
* Kích hoạt (activate) và thu hồi (rollback) phiên bản cấu hình runtime mà không cần biên dịch lại hay khởi động lại ứng dụng.

### 2.2. Các yếu tố loại trừ tuyệt đối (Strictly Out of Scope)
* **KHÔNG** cho phép người dùng tự tạo thực thể (entity) hay bảng cơ sở dữ liệu động tại runtime.
* **KHÔNG** biên dịch hoặc thực thi mã nguồn, script động của người dùng (JavaScript, Python, Groovy, SQL).
* **KHÔNG** xây dựng giao diện kéo thả luồng công việc tổng quát (Visual Workflow Designer kiểu BPMN/Camunda).
* **KHÔNG** tích hợp cổng thanh toán thực tế (VNPAY, Momo, Stripe) — chỉ mô phỏng thanh toán (Simulated Payments).
* **KHÔNG** hỗ trợ kiến trúc plugin tải động (Dynamic OSGi/Plugin JAR loading).

---

## 3. Miền Nghiệp Vụ Pilot (Pilot Business Domains)

| Đặc Điểm Nghiệp Vụ | Miền A: Ẩm Thực (F&B) | Miền B: Dịch Vụ Giải Trí (Entertainment) |
| :--- | :--- | :--- |
| **Mô hình thí điểm** | Nhà hàng, Quán Cà phê | Quán Bi-a (Billiards), Quán Karaoke |
| **Tài nguyên vận hành (Resource)** | Bàn ăn, Quầy bar (vị trí ngồi) | Bàn Bida (Carom, Libre, Pool), Phòng Karaoke (Standard, VIP) |
| **Bản chất phiên (Session)** | Không bắt buộc; khách ngồi không tính tiền theo giờ | **Bắt buộc & Độc quyền**; 1 tài nguyên chỉ có 1 phiên hoạt động |
| **Cơ chế tính giá (Pricing)** | `FIXED_PRICE` dựa trên sản phẩm/món được gọi | `TIME_BASED` (cước giờ bàn/phòng) + `FIXED_PRICE` (đồ uống, dịch vụ) |
| **Điểm bắt đầu doanh thu** | Khi tạo đơn hàng (Order) và thêm món | Khi mở phiên (Start Session) sử dụng bàn/phòng |
| **Quy trình kết thúc** | Khách ăn xong -> In hóa đơn -> Thanh toán | Kết thúc phiên -> Chốt cước giờ vào Order -> Thanh toán gộp |

Nhóm Entertainment trong bảng là cách nhóm nghiệp vụ tương tự, **không** có nghĩa một tenant thí điểm dùng chung cả bàn bi-a và phòng karaoke. Bi-a và karaoke là hai loại hình doanh nghiệp riêng theo mục 1.3.

---

## 4. Vai Trò Người Dùng & Ma Trận Phân Quyền (Actors & RBAC)

Hệ thống phân cấp người dùng theo mô hình kết hợp: **Tenant Scope (Toàn doanh nghiệp)** và **Branch Scope (Cấp chi nhánh)**.

```mermaid
graph TD
    SystemAdmin["System Admin (Nền tảng)"]
    BusinessOwner["Business Owner (Chủ doanh nghiệp)"]
    BranchManager["Branch Manager (Quản lý chi nhánh)"]
    StaffCashier["Staff / Cashier (Thu ngân, nhân viên)"]

    SystemAdmin -->|Quản trị toàn hệ thống, tạo Tenant| BusinessOwner
    BusinessOwner -->|Quản trị toàn bộ chi nhánh, cấu hình| BranchManager
    BranchManager -->|Quản lý vận hành chi nhánh| StaffCashier
```

### 4.1. Danh mục vai trò (Roles)
1. **`ROLE_SYSTEM_ADMIN`**: Quản trị viên cấp cao của nền tảng; có quyền khởi tạo Tenant, giám sát tài nguyên hạ tầng, không can thiệp vào dữ liệu kinh doanh của khách hàng.
2. **`ROLE_BUSINESS_OWNER`**: Chủ sở hữu doanh nghiệp; toàn quyền trên Tenant của mình: quản lý chi nhánh, quản lý nhân sự, thiết lập cấu hình nghiệp vụ, xem báo cáo tổng hợp toàn doanh nghiệp.
3. **`ROLE_BRANCH_MANAGER`**: Quản lý chi nhánh cụ thể; quản lý tài nguyên, nhân viên thuộc chi nhánh, duyệt hủy đơn, xem báo cáo chi nhánh.
4. **`ROLE_CASHIER` / `ROLE_STAFF`**: Nhân viên thu ngân/phục vụ tại chi nhánh; thực hiện các thao tác vận hành hàng ngày (mở/đóng bàn, tạo đơn, thêm món, ghi nhận thanh toán mô phỏng).

### 4.2. Ma trận phân quyền chức năng (Permission Matrix)

| Chức Năng | System Admin | Business Owner | Branch Manager | Staff / Cashier | Phạm Vi Cách Ly |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Quản lý Tenant (Tạo/Khóa Tenant) | **X** | - | - | - | Toàn hệ thống |
| Quản lý Chi nhánh (Tạo/Sửa Branch) | - | **X** | - | - | Tenant |
| Quản lý Cấu hình (Config/Pricing/FSM) | - | **X** | - | - | Tenant |
| Quản lý Danh mục (Catalog món/dịch vụ) | - | **X** | **X** (chỉ xem) | **X** (chỉ xem) | Tenant / Branch |
| Quản lý Tài nguyên (Tạo/Sửa Bàn/Phòng) | - | **X** | **X** | - | Branch |
| Bắt đầu / Kết thúc Session | - | - | **X** | **X** | Branch |
| Tạo / Cập nhật Đơn hàng (Order) | - | - | **X** | **X** | Branch |
| Hủy Đơn hàng / Hủy Session | - | **X** | **X** | - | Branch |
| Ghi nhận Thanh toán (Simulated Checkout) | - | - | **X** | **X** | Branch |
| Báo cáo Vận hành Tức thời (OLTP) | - | **X** | **X** | **X** (ca trực) | Branch / Tenant |
| Báo cáo Phân tích Nâng cao (ETL Mart) | - | **X** | **X** | - | Tenant / Branch |

---

## 5. Yêu Cầu Chức Năng (Functional Requirements)

Mỗi yêu cầu chức năng được đánh mã định danh duy nhất (Traceable ID) để theo dõi xuyên suốt từ thiết kế, database đến kiểm thử.

### 5.1. Phân hệ Quản trị Doanh nghiệp & Chi nhánh (Tenant & Branch Management)
* **`REQ-TEN-01`**: Hệ thống phải hỗ trợ nhiều Tenant (Multi-tenancy) theo kiến trúc dùng chung CSDL (Shared Database, Discriminator Column `tenant_id`).
* **`REQ-TEN-02`**: Một Tenant có thể có một hoặc nhiều Chi nhánh (`branches`).
* **`REQ-TEN-03`**: Mọi truy vấn và thao tác ghi dữ liệu nghiệp vụ (Catalog, Resource, Order, Session, Payment) bắt buộc phải được gắn chặt với `tenant_id` và `branch_id`.

### 5.2. Phân hệ Định danh & Phân quyền (Identity & Access Control)
* **`REQ-SEC-01`**: Xác thực người dùng thông qua chuẩn REST API sử dụng JSON Web Token (JWT).
* **`REQ-SEC-02`**: Token JWT phải chứa thông tin nhận diện người dùng, `tenant_id`, danh sách `branch_ids` được phép truy cập, và danh sách vai trò (`roles`).
* **`REQ-SEC-03`**: Hệ thống phải ngăn chặn tuyệt đối tình trạng rò rỉ dữ liệu chéo giữa các Tenant (Cross-Tenant Data Leakage) ở cả tầng Filter/Interceptor và tầng Repository Query.

### 5.3. Phân hệ Danh mục Sản phẩm & Dịch vụ (Catalog Management)
* **`REQ-CAT-01`**: Cho phép định nghĩa sản phẩm (món ăn, đồ uống) và dịch vụ (khăn lạnh, tiền công, phụ thu).
* **`REQ-CAT-02`**: Mỗi mặt hàng trong Catalog có đơn giá chuẩn (`base_price`), đơn vị tính, danh mục nhóm và trạng thái kích hoạt (`is_active`).
* **`REQ-CAT-03` (Bảo toàn lịch sử giá)**: Khi giá của mặt hàng trong Catalog thay đổi, các đơn hàng (`orders`) đã tạo trước đó phải giữ nguyên mức giá tại thời điểm đặt hàng (Historical Price Snapshot).

### 5.4. Phân hệ Tài nguyên Vận hành (Operational Resources)
* **`REQ-RES-01`**: Hệ thống hỗ trợ quản lý tài nguyên phục vụ (Bàn F&B, Bàn Bi-a, Phòng Karaoke) thuộc từng chi nhánh.
* **`REQ-RES-02`**: Mỗi tài nguyên phải có loại tài nguyên (`resource_type`), sức chứa (`capacity`), và trạng thái vận hành (`AVAILABLE`, `OCCUPIED`, `MAINTENANCE`, `RESERVED`).
* **`REQ-RES-03` (Bất biến độc quyền)**: Đối với các tài nguyên tính giờ (Bi-a, Karaoke), tại một thời điểm chỉ cho phép tối đa 1 phiên sử dụng (`Session`) ở trạng thái hoạt động (`ACTIVE`).

### 5.5. Phân hệ Đơn hàng & Dòng hàng (Orders & Order Items)
* **`REQ-ORD-01`**: Đơn hàng lưu trữ giao dịch thương mại giữa khách hàng và doanh nghiệp tại một chi nhánh.
* **`REQ-ORD-02`**: Một đơn hàng có thể gắn với một tài nguyên phục vụ (`resource_id`) hoặc là đơn mang về (`take-away`).
* **`REQ-ORD-03`**: Mỗi dòng hàng (`order_item`) phải lưu bản sao chụp (Snapshot) tên sản phẩm, đơn giá tại thời điểm thêm vào, số lượng, và thành tiền.
* **`REQ-ORD-04`**: Máy chủ backend là nguồn duy nhất có thẩm quyền tính toán tổng tiền đơn hàng (`subtotal`, `tax_amount`, `discount_amount`, `total_amount`). Tuyệt đối không tin cậy tổng tiền do client gửi lên.

### 5.6. Phân hệ Phiên sử dụng Thời gian (Sessions)
* **`REQ-SES-01`**: Hỗ trợ mở phiên (`start_session`) cho tài nguyên dịch vụ giải trí, tự động tạo một Đơn hàng mở (`Open Order`) liên kết.
* **`REQ-SES-02`**: Ghi nhận thời điểm bắt đầu (`start_time`) dựa trên đồng hồ chính xác của máy chủ (Server Clock UTC/OffsetDateTime).
* **`REQ-SES-03`**: Khách hàng có thể gọi thêm đồ ăn, đồ uống hoặc dịch vụ trong suốt phiên; các món này được ghi nhận trực tiếp vào Đơn hàng liên kết của phiên.
* **`REQ-SES-04`**: Khi kết thúc phiên (`end_session`), hệ thống chốt `end_time`, tính toán cước giờ (`time_charge`) dựa trên chiến lược định giá được cấu hình, và hạch toán dòng cước này vào Đơn hàng.
* **`REQ-SES-05`**: Chuyển trạng thái tài nguyên từ `OCCUPIED` về `AVAILABLE` ngay sau khi phiên kết thúc hoặc thanh toán hoàn tất.

### 5.7. Phân hệ Thanh toán Mô phỏng (Simulated Checkout & Payments)
* **`REQ-PAY-01`**: Hỗ trợ ghi nhận thanh toán mô phỏng cho Đơn hàng với các phương thức: `CASH` (Tiền mặt), `CARD` (Thẻ ngân hàng), `TRANSFER` (Chuyển khoản mô phỏng).
* **`REQ-PAY-02`**: Đơn hàng chỉ được thanh toán khi ở trạng thái hợp lệ (`PENDING_PAYMENT`).
* **`REQ-PAY-03` (Chống thanh toán trùng lặp)**: Áp dụng khóa Idempotency Key để ngăn chặn việc gửi yêu cầu thanh toán 2 lần gây trùng lặp hóa đơn hoặc ghi nhận thừa tiền.
* **`REQ-PAY-04`**: Sau khi thanh toán thành công, Đơn hàng chuyển sang trạng thái `COMPLETED` và không thể chỉnh sửa thêm bất kỳ dòng hàng nào.

### 5.8. Phân hệ Động cơ Cấu hình & Trạng thái (Config & Bounded FSM Engine)
* **`REQ-CFG-01`**: Hệ thống cho phép thiết lập cấu hình theo mẫu ngành (Industry Templates: `FNB_RESTAURANT`, `ENTERTAINMENT_BILLIARDS`, `ENTERTAINMENT_KARAOKE`).
* **`REQ-CFG-02`**: Cấu hình lưu trữ dưới dạng phiên bản (`version`), phân định giữa bản nháp (`DRAFT`) và bản đang áp dụng (`ACTIVE`).
* **`REQ-CFG-03`**: Cấu hình mới chỉ được kích hoạt sau khi vượt qua bộ kiểm tra tính toàn vẹn (Validation Rules: không chứa vòng lặp trạng thái chết, mã trạng thái và hành động phải thuộc danh mục được hệ thống hỗ trợ).
* **`REQ-CFG-04`**: Mọi thay đổi cấu hình runtime không làm ảnh hưởng đến các phiên và đơn hàng đang diễn ra (`IN_PROGRESS`); các giao dịch hiện tại tiếp tục áp dụng quy tắc tại thời điểm khởi tạo.

### 5.9. Phân hệ Kỹ thuật Dữ liệu & Báo cáo (Data Engineering & Analytics)
* **`REQ-DENG-01`**: Xây dựng pipeline Python Batch ETL trích xuất dữ liệu từ các bảng nghiệp vụ vận hành (OLTP).
* **`REQ-DENG-02`**: Biến đổi dữ liệu theo các quy tắc nghiệp vụ đã thống nhất và nạp vào schema `analytics` (Star Schema) với các bảng Fact và Dimension.
* **`REQ-DENG-03`**: Quá trình nạp dữ liệu phân tích phải đảm bảo tính lũy thừa (Idempotency) — chạy lại nhiều lần một mẻ (batch) không làm sai lệch số liệu.
* **`REQ-DENG-04`**: Hỗ trợ các báo cáo vận hành: Doanh thu theo chi nhánh/doanh nghiệp theo ngày/tuần/tháng, hiệu suất khai thác tài nguyên (tỷ lệ lấp đầy bàn/phòng), top sản phẩm bán chạy.

---

## 6. Yêu Cầu Phi Chức Năng (Non-Functional Requirements)

* **`NFR-PERF-01` (Thời gian phản hồi)**: 95% các yêu cầu HTTP API vận hành (tạo đơn, thêm món, mở/đóng bàn) phải phản hồi dưới 300ms trong điều kiện tải chuẩn.
* **`NFR-CONS-01` (Toàn vẹn tiền tệ)**: Toàn bộ phép tính tiền tệ phải sử dụng kiểu dữ liệu `BigDecimal` (Java) và `NUMERIC(15, 2)` (PostgreSQL). Tuyệt đối không dùng kiểu số thực (`float`, `double`).
* **`NFR-CONC-01` (An toàn tương tranh)**: Hệ thống phải ngăn chặn hoàn toàn tình trạng Race Condition khi hai người dùng cùng mở phiên trên một bàn bi-a/phòng karaoke tại cùng một thời điểm.
* **`NFR-SEC-01` (Bảo mật truy cập)**: Không một API nào (ngoại trừ endpoint `/api/v1/auth/**`) được phép truy cập mà không có Header xác thực hợp lệ.
* **`NFR-AUDIT-01` (Truy vết kiểm toán)**: Mọi bảng dữ liệu nghiệp vụ bắt buộc phải có các trường kiểm toán chuẩn: `created_at`, `created_by`, `updated_at`, `updated_by`.

---

## 7. Ma Trận Quyết Định & Các Giả Định Nghiệp Vụ (Decisions & Assumptions)

| Mã | Vấn Đề Nghiệp Vụ | Quyết Định Đã Thống Nhất | Cơ Sở Quyết Định & Rủi Ro Cần Quản Lý |
| :--- | :--- | :--- | :--- |
| **`DEC-01`** | Quan hệ Session & Order | **Session liên kết 1-1 với 1 Order mở** | Khách chơi bida/karaoke thường gọi nước trong lúc chơi và thanh toán gộp một lần khi ra về. Tránh phân tán giao dịch thanh toán. |
| **`DEC-02`** | Phạm vi Phân cấp Đa chi nhánh | **Hỗ trợ đầy đủ Tenant -> Branches** | Dù là đồ án học kỳ, mô hình này chứng minh năng lực kiến trúc chuyên nghiệp và đáp ứng trọn vẹn yêu cầu báo cáo so sánh giữa các chi nhánh. |
| **`DEC-03`** | Động cơ Workflow Cấu hình | **Bounded Finite State Machine (FSM)** | Tránh bẫy sa đà vào việc viết workflow engine tổng quát. Sử dụng ma trận trạng thái có hook hành động định nghĩa sẵn, vừa linh hoạt vừa khả thi 100%. |
| **`DEC-04`** | Lưu trữ Dữ liệu Phân tích | **Schema `analytics` trong cùng PostgreSQL** | Tiết kiệm tài nguyên máy chủ cục bộ (Local Docker Compose), đơn giản hóa kết nối ETL nhưng vẫn đảm bảo tính độc lập logic giữa OLTP và OLAP. |
| **`DEC-05`** | Thanh toán | **Simulated Payment Gateway** | Không dùng gateway ngoài; mô phỏng quá trình thanh toán nội bộ với đầy đủ mã phản hồi, trạng thái và Idempotency. |

---

## 8. Tiêu Chí Nghiệm Thu Tổng Thể (Acceptance Criteria)

1. **AC-01 (Hoàn thành chu trình F&B)**: Nhân viên tạo đơn hàng cho Bàn A1 -> Thêm 2 món -> Cập nhật số lượng -> Hệ thống tính đúng tổng tiền -> Thanh toán mô phỏng thành công -> Bàn A1 được giải phóng về `AVAILABLE`.
2. **AC-02 (Hoàn thành chu trình Entertainment)**: Nhân viên mở phiên Bàn Bida 01 -> Trạng thái bàn chuyển sang `OCCUPIED` -> Hệ thống tự sinh Order mở -> Thêm 2 chai nước suối -> Chơi 1 giờ 15 phút -> Kết thúc phiên -> Hệ thống tính chính xác tiền giờ theo cấu hình và cộng gộp tiền nước -> Thanh toán thành công -> Bàn chuyển về `AVAILABLE`.
3. **AC-03 (Chống xung đột tương tranh)**: Hai tiến trình gửi đồng thời yêu cầu mở phiên trên cùng Bàn Bida 01 -> Đúng 1 yêu cầu thành công (HTTP 201), yêu cầu còn lại thất bại an toàn (HTTP 409 Conflict) mà không làm lỗi dữ liệu.
4. **AC-04 (Cách ly dữ liệu Tenant)**: Người dùng thuộc Tenant A gửi request kèm ID của thực thể thuộc Tenant B -> Hệ thống từ chối với lỗi HTTP 403 Forbidden hoặc HTTP 404 Not Found, không lộ bất kỳ thông tin nào của Tenant B.
5. **AC-05 (Tính toàn vẹn của ETL)**: Chạy pipeline Python ETL lần 1 -> Số liệu báo cáo doanh thu khớp 100% với dữ liệu đơn hàng đã thanh toán trong OLTP; Chạy lại ETL lần 2 cho cùng khoảng thời gian -> Số liệu không bị nhân đôi (Idempotent).
