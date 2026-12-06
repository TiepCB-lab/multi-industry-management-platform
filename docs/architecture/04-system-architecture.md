# 04. Kiến Trúc Hệ Thống (System Architecture)

> Cập nhật 06/12/2026: các sơ đồ dưới đây mô tả kiến trúc mục tiêu và ranh giới chính, không chứng minh mọi thành phần trong sơ đồ đã vận hành. Ứng dụng hiện chạy backend Spring Boot, frontend React, PostgreSQL và ETL batch riêng; F17 bổ sung khu vực và sơ đồ lưu trong backend tại [tài liệu F17](12-resource-floor-plans.md).

---

## 1. Phong Cách Kiến Trúc & Lý Do Lựa Chọn (Architecture Style: Modular Monolith)

### 1.1. So sánh chiến lược: Modular Monolith vs. Microservices

| Tiêu Chí So Sánh | Modular Monolith (Được Lựa Chọn) | Microservices (Bị Từ Chối) |
| :--- | :--- | :--- |
| **Độ phức tạp vận hành** | **Thấp:** 1 tiến trình JVM duy nhất, 1 CSDL PostgreSQL, dễ triển khai qua Docker Compose. | **Rất cao:** Phải quản lý API Gateway, Service Discovery, Distributed Tracing, Circuit Breaker. |
| **Giao dịch dữ liệu** | **ACID chuẩn xác:** Tận dụng Transaction cục bộ của Spring Boot & DB cho các thao tác phức tạp (Session + Order + Payment). | **Phức tạp (Eventual Consistency):** Phải dùng Saga Pattern, Two-Phase Commit, xử lý bù trừ giao dịch lỗi. |
| **Độ trễ mạng** | **Bằng 0:** Gọi trực tiếp qua Java Interface trong bộ nhớ JVM. | **Cao:** Gọi qua HTTP/gRPC giữa các service độc lập. |
| **Quy mô nhóm phát triển** | **Tối ưu:** 2 thành viên (Thành viên 1: Backend Core + Admin Frontend; Thành viên 2: Data Engineering + Analytics & POS Frontend) làm việc tập trung theo domain, không phân tán công sức. | **Bất khả thi:** Vượt quá khả năng quản lý và kiểm thử của nhóm 2 người trong 1 học kỳ. |
| **Khả năng mở rộng tương lai**| **Rất tốt:** Các module được phân tách ranh giới rõ ràng, sẵn sàng trích xuất thành microservice khi cần. | - |

**Kết luận kiến trúc:** Kiến trúc **Modular Monolith** là lựa chọn đúng đắn và chuẩn mực nhất, cân đối hoàn hảo giữa chất lượng kỹ thuật, tính module hóa cao và tiến độ của đồ án.

---

## 2. Sơ Đồ Ngữ Cảnh Hệ Thống (C4 Context Diagram)

```mermaid
graph TD
    User["Người Dùng (Owner, Manager, Cashier, Staff)"]
    SysAdmin["Quản Trị Viên Hệ Thống (Platform Admin)"]
    
    subgraph MultiIndustryPlatform ["Hệ Thống Quản Lý Đa Ngành (Multi-Industry Management Platform)"]
        BackendApp["Backend Application (Spring Boot Modular Monolith)"]
        AnalyticsEngine["Analytics & Reporting Pipeline (Python Batch ETL)"]
    end

    PostgreSQL[("PostgreSQL Database\n- Schema: public (OLTP)\n- Schema: analytics (OLAP)")]

    User -->|Sử dụng giao diện React Web/POS qua REST API| BackendApp
    SysAdmin -->|Quản trị nền tảng, kích hoạt template| BackendApp
    BackendApp -->|Đọc / Ghi giao dịch vận hành| PostgreSQL
    AnalyticsEngine -->|Trích xuất dữ liệu mẻ (Batch Extract)| PostgreSQL
    AnalyticsEngine -->|Biến đổi & Nạp vào Star Schema| PostgreSQL
    BackendApp -->|Truy vấn báo cáo phân tích| PostgreSQL
```

---

## 3. Sơ Đồ Thành Phần Vận Hành (C4 Container Diagram)

```mermaid
graph LR
    subgraph ClientLayer ["Client Layer"]
        WebSPA["React SPA / POS Client\n(React + TypeScript + Vite)"]
    end

    subgraph AppHost ["Docker Host / Local Machine"]
        subgraph BackendContainer ["Backend Monolith (Java 25 - Spring Boot 4.1.x)"]
            RESTController["REST API Controllers"]
            SecurityModule["Spring Security + JWT Filter"]
            
            subgraph BusinessModules ["Spring Modular Monolith"]
                TenantMod["Tenant & Branch Module"]
                UserMod["User & RBAC Module"]
                CatalogMod["Catalog Module"]
                ResourceMod["Resource Module"]
                SessionMod["Session Module"]
                OrderMod["Order Module"]
                PaymentMod["Simulated Payment Module"]
                ConfigMod["Config & FSM Engine"]
                ReportingMod["Read-only Reporting API"]
            end
            
            DataAccess["Spring Data JPA / Flyway"]
        end

        subgraph DataEngContainer ["Data Pipeline (Python 3.11)"]
            ETLScript["Python Batch ETL Pipeline\n(Extract -> Transform -> Load)"]
        end

        subgraph DatabaseContainer ["PostgreSQL 16+ Database"]
            OLTPSchema[("Schema: public\n(Transactional Tables)")]
            OLAPSchema[("Schema: analytics\n(Star Schema Facts & Dims)")]
        end
    end

    WebSPA -->|HTTPS / REST API| RESTController
    RESTController --> SecurityModule
    SecurityModule --> BusinessModules
    BusinessModules --> DataAccess
    DataAccess -->|JDBC Transactional| OLTPSchema
    ReportingMod -->|Read-only analytics queries| OLAPSchema
    
    ETLScript -->|Batch Read| OLTPSchema
    ETLScript -->|Idempotent UPSERT| OLAPSchema
    DataAccess -->|Analytical Read Queries| OLAPSchema
```

---

## 4. Phân Định Ranh Giới Module & Cấu Trúc Gói (Package Structure)

Nhằm đảm bảo tính độc lập và ngăn chặn phụ thuộc chéo (Circular Dependencies), hệ thống áp dụng cấu trúc thư mục dạng Package-by-Feature / Modular Domain:

```
com.multiindustry.platform
├── common/                     # Thư viện dùng chung nền tảng
│   ├── domain/                 # Value Objects: Money, TimeWindow, TenantBranchScope
│   ├── exception/              # Global Exceptions & Error Responses (ProblemDetail)
│   ├── security/               # TenantContextHolder, CurrentUser
│   └── util/                   # DateUtils, Constants
├── modules/
│   ├── tenant/                 # Quản lý Doanh nghiệp & Chi nhánh
│   │   ├── domain/             # Tenant, Branch entities
│   │   ├── dto/                # Request/Response DTOs
│   │   ├── repository/         # Spring Data Repositories
│   │   ├── service/            # TenantService, BranchService
│   │   └── web/                # TenantController, BranchController
│   ├── identity/               # Người dùng, Xác thực & Phân quyền
│   ├── catalog/                # Quản lý Danh mục Món ăn, Dịch vụ
│   ├── resource/               # Quản lý Bàn, Phòng, Trạng thái
│   ├── session/                # Quản lý Phiên thời gian Bi-a/Karaoke
│   ├── order/                  # Quản lý Đơn hàng, Dòng hàng, Tính tiền
│   ├── payment/                # Mô phỏng Giao dịch Thanh toán
│   ├── configuration/          # Engine Cấu hình ngành, Tham số giá & FSM
│   └── analytics/              # API truy vấn dữ liệu báo cáo từ schema analytics
└── ManagementPlatformApplication.java
```

### 4.1. Cấu trúc repository

```text
repository-root/
├── backend/                 # Spring Boot application, Maven wrapper, tests
├── frontend/                # React 19 + TypeScript + Vite + Tailwind CSS + shadcn/ui + React Router + TanStack Query
├── data-platform/pipeline/  # Python batch ETL
├── contracts/               # Shared API contracts (OpenAPI planned)
├── docs/                    # Architecture and technology documentation
└── docker-compose.yml       # Local PostgreSQL, backend, frontend, optional ETL
```

Frontend và backend là hai ứng dụng riêng trong cùng repository. Frontend gọi REST API có phiên bản; backend giữ toàn bộ quy tắc nghiệp vụ và quyền truy cập dữ liệu. Desktop shell cho Windows và client mobile là quyết định triển khai riêng, không nằm trong phạm vi frontend hiện tại.

---

## 5. Quy Tắc Giao Tiếp Giữa Các Module (Inter-Module Communication Rules)

Hệ thống thiết lập 4 quy tắc kiến trúc bất biến nhằm duy trì tính nguyên vẹn của Modular Monolith:

1. **Tuyệt đối không truy cập Repository chéo (No Cross-Module Repository Access):**
   * Module `Order` **KHÔNG ĐƯỢC** inject `CatalogRepository` hay `ResourceRepository`.
   * Mọi nhu cầu truy xuất dữ liệu từ module khác bắt buộc phải thông qua Public Service Interface của module đó (vd: `CatalogQueryService.getPublishedItemById(itemId)`).

2. **Giao tiếp qua DTO hoặc Sự kiện Nội bộ (DTO / Domain Event Interfaces):**
   * Các thực thể JPA Entity không bao giờ được truyền trực tiếp qua ranh giới module. Phải đóng gói thành DTO bất biến (Java Record) hoặc Domain Event (vd: `SessionEndedEvent`, `OrderCompletedEvent`).

3. **Ngăn chặn triệt để phụ thuộc vòng (No Circular Dependencies):**
   * Thứ tự phụ thuộc được kiểm soát một chiều nghiêm ngặt:
     `Tenant/Identity` -> `Catalog/Resource` -> `Session` -> `Order` -> `Payment`.
   * `Order` biết về `Session` (để gán cước giờ); nhưng `Session` không can thiệp vào nghiệp vụ dòng hàng của `Order`.

4. **Biên giao dịch rõ ràng (Transaction Boundary per Use Case):**
   * Mỗi use case giao dịch (vd: `EndSessionAndSettle`) được điều phối bởi một Orchestrator Application Service tại tầng nghiệp vụ với `@Transactional`, đảm bảo tính nguyên tử (Atomicity).

---

## 6. Sổ Bộ Quyết Định Kiến Trúc Trọng Tâm (Key Architecture Decisions)

* **ADR-01 (Kiến trúc Monolith):** Chọn Modular Monolith thay vì Microservices để phù hợp năng lực nhóm 2 người, loại bỏ chi phí mạng và độ phức tạp distributed tracing.
* **ADR-02 (Java 25 & Spring Boot 4.1.x):** Sử dụng phiên bản Java LTS hiện đại nhất kết hợp Spring Boot chính thức để tận dụng Virtual Threads, Records, Pattern Matching và hiệu năng tối ưu.
* **ADR-03 (PostgreSQL Dual-Schema):** Sử dụng 1 database vật lý nhưng chia 2 schema logic (`public` cho nghiệp vụ OLTP và `analytics` cho phân tích OLAP) giúp vừa dễ quản lý hạ tầng vừa bảo toàn tính toàn vẹn dữ liệu.
* **ADR-04 (Xử lý tiền tệ):** Cấm tuyệt đối kiểu số thực (`float`/`double`); bắt buộc sử dụng `BigDecimal` (Java) và `NUMERIC(15, 2)` (PostgreSQL) kết hợp `RoundingMode.HALF_UP`.
