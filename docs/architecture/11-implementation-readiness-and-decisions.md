# 11. Sổ Bộ Quyết Định & Cổng Sẵn Sàng Triển Khai (Decisions & Readiness Gate)

---

## 1. Sổ Bộ Quyết Định Kiến Trúc Trọng Yếu (Architecture Decision Records - ADRs)

### ADR-001: Lựa chọn Phong cách Kiến trúc Modular Monolith
* **Bối cảnh:** Dự án cần phục vụ đa ngành cho SMBs, phát triển bởi nhóm 2 người trong 1 học kỳ.
* **Quyết định:** Áp dụng **Modular Monolith** trong 1 tiến trình JVM Spring Boot duy nhất, tổ chức phân tách module nghiêm ngặt theo Package-by-Feature.
* **Lý do & Đánh đổi:** Loại bỏ toàn bộ chi phí phức tạp về hạ tầng mạng, distributed tracing và distributed transaction của Microservices nhưng vẫn giữ trọn vẹn tính module hóa sạch sẽ để có thể tách service trong tương lai.
* **Ảnh hưởng:** Toàn bộ hệ thống backend.

### ADR-002: Lựa chọn Bounded Finite State Machine (FSM) Thay Vì Workflow Engine Tổng Quát
* **Bối cảnh:** Cần hỗ trợ tùy biến quy trình theo ngành (Level 2) mà không rơi vào bẫy quá tải kỹ thuật.
* **Quyết định:** Sử dụng **Bounded FSM** với danh mục hữu hạn các trạng thái, điều kiện bảo vệ (guards) và hành động gắn sẵn (actions) được kiểm thử trước.
* **Lý do & Đánh đổi:** Loại bỏ nguy cơ lỗi bảo mật do user script (JavaScript/Python) và đảm bảo thời gian hoàn thành đồ án. Tính linh hoạt vẫn đạt 100% mục tiêu Level 2.
* **Ảnh hưởng:** Module `configuration`, `order`, `session`, `resource`.

### ADR-003: Liên kết 1-1 Giữa Session và Order Mở Trong Nghiệp Vụ Giải Trí
* **Bối cảnh:** Khách chơi bi-a/karaoke thường gọi thêm đồ uống trong phiên và thanh toán gộp một lần khi ra về.
* **Quyết định:** Khi mở `Session`, hệ thống tự động sinh ra một `Order` mở (`status = OPEN`). Khi kết thúc phiên, cước giờ được hạch toán thành một dòng cước trong `Order` này để thanh toán qua 1 giao dịch duy nhất.
* **Lý do & Đánh đổi:** Phản ánh đúng 100% hành vi thực tế tại các quán bi-a/karaoke; tránh việc khách hàng phải trả 2 lần tiền riêng biệt.
* **Ảnh hưởng:** Module `session`, `order`, `payment`.

### ADR-004: Kiến trúc Lưu trữ PostgreSQL Dual-Schema (OLTP & OLAP)
* **Bối cảnh:** Cần phân tách giữa dữ liệu giao dịch trực tuyến và dữ liệu phân tích báo cáo do thành viên Data Engineer phụ trách.
* **Quyết định:** Sử dụng cùng 1 cụm PostgreSQL vật lý nhưng phân chia 2 schema logic độc lập: `public` (giao dịch vận hành) và `analytics` (mô hình Star Schema).
* **Lý do & Đánh đổi:** Tinh giản tối đa việc cài đặt môi trường phát triển cục bộ qua Docker Compose; loại bỏ việc duy trì 2 CSDL riêng nhưng vẫn đảm bảo tính độc lập về mô hình dữ liệu.
* **Ảnh hưởng:** CSDL PostgreSQL, Module `analytics`, Python ETL pipeline.

### ADR-005: Chống Xung Đột Tương Tranh Bằng Partial Unique Index & Khóa Dòng
* **Bối cảnh:** Nguy cơ 2 thu ngân cùng bấm mở 1 bàn bi-a đồng thời gây ra 2 phiên cùng hoạt động.
* **Quyết định:** Áp dụng Partial Unique Index `CREATE UNIQUE INDEX uq_active_resource_session ON sessions (resource_id) WHERE status = 'ACTIVE'` kết hợp `SELECT ... FOR UPDATE` trên bảng tài nguyên.
* **Lý do & Đánh đổi:** Đảm bảo tính toàn vẹn tuyệt đối ở tầng CSDL; ngay cả khi ứng dụng bị nghẽn mạng thì CSDL vẫn bảo vệ dữ liệu không bao giờ bị sai.
* **Ảnh hưởng:** Module `resource`, `session`, bảng CSDL `sessions`.

### ADR-006: Tính Tiền Máy Chủ Với Đồng Hồ UTC & BigDecimal
* **Bối cảnh:** Yêu cầu độ chính xác tài chính và ngăn chặn gian lận thời gian từ phía client.
* **Quyết định:** Máy chủ là nơi duy nhất ghi nhận `start_time`, `end_time` (chuẩn UTC) và tính toán số tiền bằng kiểu `BigDecimal` kết hợp `RoundingMode.HALF_UP` hoặc `CEILING`.
* **Ảnh hưởng:** Module `order`, `session`, `pricing`.

### ADR-007: Cách Ly Đa Người Thuê Phòng Thủ Chiều Sâu (Defense-in-Depth)
* **Bối cảnh:** Ngăn chặn tuyệt đối việc người dùng xem hoặc sửa dữ liệu của doanh nghiệp khác.
* **Quyết định:** Kết hợp 3 tầng bảo vệ: (1) Trích xuất `tenant_id` từ JWT token vào `TenantContextHolder`, (2) Mọi câu lệnh JPA bắt buộc có điều kiện `WHERE tenant_id = ?`, (3) Trả về HTTP 404 thay vì 403 để chống rò rỉ ID.
* **Ảnh hưởng:** Toàn bộ tầng bảo mật và tầng Repository.

### ADR-008: Đường Ống Python Batch ETL Lũy Thừa (Idempotent UPSERTs)
* **Bối cảnh:** Dữ liệu phân tích cần được tổng hợp định kỳ và không bị sai lệch nếu chạy lại sau sự cố.
* **Quyết định:** Sử dụng Python 3.11 chạy batch, nạp dữ liệu bằng cơ chế `ON CONFLICT DO UPDATE` vào Fact tables.
* **Ảnh hưởng:** Phân hệ Data Engineering, schema `analytics`.

---

## 2. Cổng Đánh Giá Mức Độ Sẵn Sàng Kiến Trúc (Architecture Readiness Gate)

Dưới đây là bảng đánh giá nghiêm ngặt theo các tiêu chí của Phase 5:

| Tiêu Chí Đánh Giá (Readiness Item) | Trạng Thái | Minh Chứng & Biện Luận Cụ Thể (Concrete Justification) |
| :--- | :---: | :--- |
| **1. Ranh giới sản phẩm rõ ràng** | **PASS** | Đã định vị chính xác Cấp độ 2 (Configurable Platform), loại trừ rõ ràng No-code/Script engines trong `01-project-scope-and-requirements.md`. |
| **2. Quy tắc nghiệp vụ cốt lõi đã chốt** | **PASS** | Đã chốt và thống nhất 4 quyết định then chốt: Session-Order 1-1, Tenant-Branch, Bounded FSM, Dual-Schema PostgreSQL. |
| **3. Mô hình miền nhất quán nội bộ** | **PASS** | Các Aggregate Roots (`Tenant`, `Resource`, `Session`, `Order`) và Value Objects (`Money`, `TimeWindow`) phân định rõ ràng trong `02-domain-model.md`. |
| **4. Lược đồ CSDL khớp với Domain** | **PASS** | Bảng DDL, kiểu dữ liệu `NUMERIC(15, 2)`, `TIMESTAMPTZ`, khóa ngoại và Partial Unique Index đã được đặc tả hoàn chỉnh trong `05-database-design.md`. |
| **5. Hợp đồng API khớp với Domain & Phân quyền** | **PASS** | Endpoint inventory, DTOs, chuẩn ProblemDetail RFC 7807 và ma trận RBAC đã đặc tả đầy đủ trong `06-api-contracts.md`. |
| **6. Trách nhiệm & Phụ thuộc Module rõ ràng**| **PASS** | Cấu trúc Modular Monolith, quy tắc không gọi repository chéo, giao tiếp qua Service DTOs được quy định tại `04-system-architecture.md`. |
| **7. Tính toán tiền tệ tất định** | **PASS** | Không dùng số thực; công thức định giá cố định và theo thời gian (`TIME_BASED`) sử dụng `BigDecimal` được chuẩn hóa tại `07-configuration-pricing-and-workflow-engine.md`. |
| **8. Chuyển đổi trạng thái & Biên giao dịch** | **PASS** | Ma trận FSM cho Resource, Session, Order, Payment cùng với biên giao dịch `@Transactional` đã được vẽ chi tiết trong `03-business-workflows-and-state-machines.md`. |
| **9. Cách ly Tenant an toàn & kiểm thử được** | **PASS** | Thiết kế TenantContext, JWT Claims và kịch bản kiểm thử rò rỉ dữ liệu đã được chi tiết hóa tại `08-security-and-nonfunctional-requirements.md`. |
| **10. Ngữ nghĩa Cấu hình & Kích hoạt rõ ràng**| **PASS** | JSON Schema cấu hình, quy tắc xác thực không có chu trình chết và quy trình kích hoạt nguyên tử tại `07-configuration-pricing-and-workflow-engine.md`. |
| **11. Nguồn, Đích & Tính lũy thừa của ETL** | **PASS** | Nguồn `public`, đích `analytics`, kiến trúc Star Schema và cơ chế `ON CONFLICT DO UPDATE` đã đặc tả tại `09-data-engineering-and-reporting.md`. |
| **12. Cấu hình triển khai tái lập được** | **PASS** | Môi trường Docker Compose, Java 25, Spring Boot 4.1.x, PostgreSQL đã được xác thực biên dịch thành công (`BUILD SUCCESS`). |
| **13. Tiêu chí nghiệm thu có thể kiểm thử** | **PASS** | 14 kịch bản kiến trúc bắt buộc (A đến N) đã có module chịu trách nhiệm và phương pháp kiểm thử cụ thể tại `10-testing-and-acceptance-strategy.md`. |
| **14. Không còn mâu thuẫn kiến trúc tồn đọng** | **PASS** | Toàn bộ tài liệu từ 01 đến 11 đồng nhất về thuật ngữ, kiểu dữ liệu, quan hệ thực thể và ranh giới hệ thống. |

---

## 3. Lộ Trình Triển Khai Chi Tiết (Implementation Roadmap)

Quá trình lập trình mã nguồn (Implementation Phase) được phân bổ theo 7 Sprint tuần tự:

```mermaid
gantt
    title Kế Hoạch Triển Khai Dự Án (7 Sprints)
    dateFormat  YYYY-MM-DD
    section Nền Tảng & Bảo Mật
    Sprint 1 - Hạ Tầng & Auth (Flyway, Tenant, User, JWT) :s1, 2026-10-20, 7d
    section Danh Mục & Tài Nguyên
    Sprint 2 - Catalog, Resource & Pricing Policies       :s2, after s1, 7d
    section Nghiệp Vụ Vận Hành
    Sprint 3 - Order Module & Chu Trình F&B               :s3, after s2, 7d
    Sprint 4 - Session Module & Chu Trình Entertainment   :s4, after s3, 7d
    section Động Cơ Cấu Hình
    Sprint 5 - Config Engine, FSM Validator & Runtime Act :s5, after s4, 7d
    section Kỹ Thuật Dữ Liệu
    Sprint 6 - Python Batch ETL & Schema Analytics        :s6, after s5, 7d
    section Kiểm Thử & Nghiệm Thu
    Sprint 7 - Kiểm Thử Tương Tranh, Security & Hoàn Thiện:s7, after s6, 7d
```

### 3.1. Chi tiết từng Sprint theo phân công 2 thành viên

* **Sprint 1 (Hạ tầng, Database, Xác thực & Khung Frontend):**
  - **Thành viên 1:** Cấu hình Flyway migration `V1__init_tenant_and_identity.sql`; Cài đặt `TenantContextHolder`, `JwtAuthenticationFilter`, `UserRepository`, `AuthService`. Khởi tạo khung Frontend (`apiClient.ts`, Interceptors inject JWT và `X-Branch-Id`, chuẩn hóa lỗi RFC 7807) và trang `LoginPage`.
  - **Thành viên 2:** Khởi tạo cấu trúc thư mục `data-platform/pipeline/`, thiết lập kết nối CSDL kép (schema `public` và `analytics`), cấu hình ban đầu cho Docker Compose (Postgres, Backend, Frontend).
  - **Kiểm thử chung:** Đăng nhập thành công, sinh token, kiểm tra phân quyền RBAC và chuyển hướng trên Frontend.

* **Sprint 2 (Danh mục, Tài nguyên, Bảng giá & UI Quản lý Bàn/Phòng):**
  - **Thành viên 1:** Flyway `V2` và `V3`. Backend: `CatalogItem`, `OperationalResource`, `PricingPolicy`, cài đặt thuật toán định giá `TimeBasedPricingStrategy`. Frontend: Xây dựng màn hình danh sách và lưới tài nguyên `ResourcesPage` (danh sách bàn, phòng, sân, loại tài nguyên).
  - **Thành viên 2:** Thiết kế các bảng chiều (Dimension Tables: `dim_resource`, `dim_tenant_branch`, `dim_time`) trong schema `analytics`. Chuẩn bị script ETL nạp dữ liệu chiều từ `public`.
  - **Kiểm thử chung:** Thêm mới/cập nhật tài nguyên từ UI, lưu trữ vào database và hiển thị chính xác theo từng chi nhánh.

* **Sprint 3 (Đơn hàng & Quy trình F&B - Backend & UI POS Bán Hàng):**
  - **Thành viên 1:** Flyway `V4`. Backend: `Order`, `OrderItem`, chức năng tạo đơn, thêm món, snapshot giá, tính tổng tiền, mô phỏng thanh toán `PaymentRecord` và giải phóng bàn F&B.
  - **Thành viên 2:** Frontend: Xây dựng màn hình gọi món & POS F&B (`OrdersPage`) với giỏ hàng, chọn mặt hàng từ catalog, tính tạm tính và xác nhận thanh toán. Data: Thiết kế bảng sự kiện `fact_daily_revenue`.
  - **Kiểm thử chung:** Luồng F&B End-to-End từ chọn món trên POS -> Backend tính giá và ghi nhận đơn -> Thanh toán và hoàn tất.

* **Sprint 4 (Phiên sử dụng Bi-a/Karaoke & UI Vận hành Trực tiếp):**
  - **Thành viên 1:** Backend: `SessionService` (Start, End, Cancel Session), tích hợp liên kết 1-1 giữa Session và Order mở. Viết bài kiểm tra tương tranh chống mở trùng bàn (Concurrency Test 20 luồng qua partial unique index và khóa dòng).
  - **Thành viên 2:** Frontend: Xây dựng màn hình Vận hành Phiên bi-a/karaoke (`SessionsPage`) hiển thị trạng thái bàn trực quan (Đang trống, Đang chơi, Chờ dọn), đồng hồ đếm giờ thời gian thực, nút Bắt đầu / Đổi bàn / Kết thúc phiên tính tiền. Data: Thiết kế bảng sự kiện `fact_resource_utilization`.
  - **Kiểm thử chung:** Mở phiên trên giao diện -> Đồng hồ đếm giờ chạy -> Gọi thêm đồ uống -> Kết thúc phiên tự động gộp tiền giờ và F&B vào một hóa đơn.

* **Sprint 5 (Động cơ Cấu hình & UI Dashboard Quản trị):**
  - **Thành viên 1:** Backend: `TenantConfiguration`, `ConfigurationValidator`, Bounded FSM Engine kích hoạt nguyên tử bản cấu hình `ACTIVE`. Frontend: Xây dựng màn hình Tổng quan `DashboardPage` cho chủ doanh nghiệp/quản lý chi nhánh.
  - **Thành viên 2:** Data: Viết logic biến đổi (Transform Module) trong Python ETL để tính toán doanh thu tổng hợp theo ca, tỷ lệ lấp đầy tài nguyên theo khung giờ.
  - **Kiểm thử chung:** Kích hoạt template cấu hình mới, kiểm tra các ràng buộc FSM và số liệu thống kê sơ bộ trên Dashboard.

* **Sprint 6 (Data Engineering & Báo cáo Analytics Trực quan):**
  - **Thành viên 2:** Hoàn thiện toàn bộ Python Batch ETL Pipeline (`extract.py`, `transform.py`, `quality_checks.py`, `load.py`) với cơ chế nạp lũy thừa `ON CONFLICT DO UPDATE`. Viết Backend module `analytics` (Read-only API từ Data Mart). Frontend: Xây dựng giao diện Báo cáo phân tích (`ReportsPage`) hiển thị biểu đồ doanh thu theo ngày, top mặt hàng bán chạy, tỷ lệ khai thác tài nguyên.
  - **Thành viên 1:** Viết kịch bản kiểm thử đối soát số liệu (Reconciliation Test) giữa bảng giao dịch `public.orders` và Data Mart `analytics.fact_daily_revenue`. Tinh chỉnh cơ chế bảo mật đa chi nhánh.
  - **Kiểm thử chung:** Chạy ETL mẻ thủ công và theo profile Docker -> Số liệu báo cáo hiển thị trên `ReportsPage` khớp 100% với doanh số thực tế.

* **Sprint 7 (Hardening, Docker Compose & Nghiệm Thu Tổng Thể):**
  - **Cả 2 thành viên:**
    - Đóng gói Docker Compose hoàn chỉnh (`postgres`, `backend`, `frontend`, `etl`).
    - Kiểm thử toàn bộ 14 kịch bản kiến trúc bắt buộc (Kịch bản A đến N).
    - Đo lường hiệu năng: 95% request nghiệp vụ hoàn thành dưới 500ms; kiểm tra rò rỉ dữ liệu đa chi nhánh.
    - Hoàn tất tài liệu báo cáo kỹ thuật và chuẩn bị kịch bản demo bảo vệ đồ án.

---

## 4. Ma Trận Phân Công Trách Nhiệm Nhóm (Team Responsibility Matrix - Cân đối 50/50)

*Toàn bộ kiến trúc và giao diện người dùng (UI/Layout/Components) của 9 màn hình Frontend do **Thành viên 1** trực tiếp thiết kế và xây dựng. Nhằm đảm bảo cân đối khối lượng công việc tổng thể và phát huy thế mạnh của từng người, khối lượng công việc của dự án được phân chia cụ thể như sau:*

| Lĩnh vực / Hạng mục | Thành viên 1: Lead Fullstack & Core Architecture | Thành viên 2: Operations, Data Platform & Analytics Lead |
| :--- | :--- | :--- |
| **Vai trò chính** | Xây dựng toàn bộ giao diện Frontend, Kiến trúc lõi Backend, Bảo mật & Quản trị hệ thống | Kỹ sư Vận hành giao dịch, Kỹ sư Dữ liệu ETL, Data Mart & Tích hợp POS/Báo cáo UI |
| **Công nghệ chủ lực** | Java 25, Spring Boot 4.1.x, Spring Security, Flyway, React 19, TypeScript, TanStack Query | Java 25, Spring Boot, Python 3.11, SQLAlchemy, Pandas, PostgreSQL (OLAP), React 19, TanStack Query |
| **Phát triển Frontend UI** | **Toàn quyền thiết kế & phát triển toàn bộ UI Frontend:**<br>- Hệ thống Layout (`WorkspaceLayout`, Sidebar, Branch Selector)<br>- Toàn bộ 9 màn hình UI: `LoginPage`, `DashboardPage`, `ResourcesPage` (kèm `FloorPlanView`), `CatalogPage`, `OrdersPage`, `SessionsPage`, `ReportsPage`, `TeamPage`, `SettingsPage`<br>- Quản lý trạng thái client `WorkspaceProvider` & theme Tailwind CSS | Phối hợp trải nghiệm người dùng và tiếp nhận các màn hình vận hành |
| **Backend Modules phụ trách** | `tenant`, `identity`, `catalog`, `resource`, `configuration` | `session`, `order`, `payment`, `analytics` (Read-only API) |
| **Cơ sở dữ liệu phụ trách** | Schema `public` (Bảng `tenants`, `branches`, `users`, `catalogs`, `resources`, `configurations`) | Schema `analytics` (Star Schema: `dim_*`, `fact_*`), Schema `public` (Bảng `sessions`, `orders`, `order_items`, `payment_records`) |
| **Data Platform** | Phối hợp định nghĩa cấu trúc dữ liệu nguồn (Source Schema Contract) | Toàn quyền thiết kế & cài đặt Python Batch ETL Pipeline (`data-platform/pipeline/`) |
| **Đấu nối API Frontend (FE-BE Integration)** | Đấu nối API vào các màn hình Quản trị/Hệ thống:<br>- `LoginPage`: Đăng nhập, lưu JWT & `active_branch_id`<br>- `DashboardPage`: Chỉ số ca, doanh thu tổng quan<br>- `ResourcesPage` & `FloorPlanView`: CRUD bàn/phòng & sơ đồ bàn<br>- `CatalogPage`: CRUD danh mục sản phẩm, bảng giá<br>- `TeamPage` & `SettingsPage`: Quản lý nhân sự và cấu hình ngành FSM | Đấu nối API vào các màn hình Vận hành/POS/Báo cáo:<br>- `SessionsPage`: Mở/kết thúc phiên bi-a/karaoke, đếm giờ server UTC, đổi bàn, tính cước<br>- `OrdersPage`: POS gọi món F&B, giỏ hàng, chốt hóa đơn gộp (Bill)<br>- `ReportsPage`: Trực quan hóa dữ liệu phân tích từ Data Mart |
| **Nhiệm vụ Kiểm thử** | Unit test thuật toán giá, Security Isolation test (Đa tenant), FSM Transition test, Đối soát số liệu | Concurrency test mở trùng bàn (20 luồng), Payment Idempotency test, Data Quality checks cho ETL |
| **Triển khai & Vận hành** | Dockerfile Backend, Dockerfile Frontend, Nginx reverse proxy | Dockerfile ETL Pipeline, Compose ETL profile, Flyway/DDL cho schema `analytics` |

