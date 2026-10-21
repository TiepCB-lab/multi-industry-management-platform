# Multi-Industry Management Platform

Nền tảng quản lý đa ngành theo mô hình **Spring Boot Modular Monolith**, phục vụ doanh nghiệp nhiều chi nhánh. Repository được tổ chức thành backend, frontend và data pipeline để các thành viên có thể phát triển theo từng phần.

> **Trạng thái:** Architecture baseline và khung mã nguồn theo từng module. Các luồng nghiệp vụ, giao diện và ETL vẫn đang được hoàn thiện bằng TODO.

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Backend | Java 25, Spring Boot 4.1.x, Maven, Spring Data JPA, Spring Security, Flyway |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, React Router, TanStack Query, Axios |
| Database | PostgreSQL 16+; schema `public` cho OLTP và `analytics` cho báo cáo |
| Data pipeline | Python 3.11, SQLAlchemy, pandas; batch ETL theo thiết kế |
| Local orchestration | Docker Compose |

Chi tiết công nghệ frontend và cách kết nối với backend nằm ở [docs/technology/frontend.md](docs/technology/frontend.md).

## Cấu trúc repository

```text
backend/                 Spring Boot Modular Monolith
  src/main/java/         common và modules theo nghiệp vụ
  src/main/resources/    cấu hình và Flyway migrations
  src/test/java/         kiểm thử backend
frontend/                React + TypeScript SPA cho quy trình Windows-first
  src/app/               composition, routing và layout
  src/modules/           UI theo module nghiệp vụ
  src/shared/            API client và thành phần dùng chung
data-platform/pipeline/  Python batch ETL
contracts/               API contract dùng chung (sẽ bổ sung OpenAPI)
docs/                    kiến trúc, công nghệ và quyết định thiết kế
docker-compose.yml       PostgreSQL, backend, frontend; ETL theo profile riêng
```

## Các module backend

- `tenant`, `identity`: doanh nghiệp, chi nhánh, người dùng và phân quyền.
- `catalog`, `resource`, `session`: danh mục, tài nguyên và phiên vận hành.
- `order`, `payment`: đơn hàng và thanh toán mô phỏng.
- `configuration`: cấu hình ngành, giá và workflow có giới hạn.
- `analytics`: API báo cáo chỉ đọc từ data mart.

## Phân công trách nhiệm nhóm (Team Roles & Work Allocation)

Dự án được phân bổ cân bằng cho nhóm 2 thành viên theo định hướng phân chia theo domain nghiệp vụ (End-to-End từ Backend, Database, Data Pipeline đến Frontend):

| Hạng mục | Thành viên 1 (Backend Core & Admin Lead) | Thành viên 2 (Data Engineering & Operations Lead) |
| :--- | :--- | :--- |
| **Trọng tâm chính** | Kiến trúc nền tảng, Đa chi nhánh, Bảo mật & Giao diện Quản trị | Kỹ thuật dữ liệu, Kho phân tích Star Schema & Giao diện POS Vận hành |
| **Backend & Database** | - Module: `tenant`, `identity`, `catalog`, `configuration`<br>- Flyway migration cho schema `public`<br>- Context đa chi nhánh & JWT Authentication Filter | - Module: `analytics` (Read-only API), phối hợp `session`, `order`, `payment`<br>- Thiết kế Schema `analytics` (Data Mart Star Schema) |
| **Data Platform** | - Định nghĩa Source Data Schema contract giữa OLTP và OLAP | - Xây dựng toàn bộ Python Batch ETL Pipeline (`data-platform/pipeline/`)<br>- Đảm bảo tính lũy thừa (Idempotency) và Data Quality checks |
| **Frontend UI** | - Khung hạ tầng Frontend: Vite, React Router, TanStack Query, `apiClient` Interceptors<br>- `LoginPage`: Xác thực & phân quyền truy cập<br>- `DashboardPage`: Tổng quan chỉ số doanh nghiệp<br>- `ResourcesPage`: Quản lý tài nguyên (Bàn, Phòng, Sân) | - `SessionsPage`: Theo dõi thời gian thực phiên Bi-a/Karaoke, đếm giờ, đổi bàn, tính cước<br>- `OrdersPage`: Giao diện POS bán hàng F&B, giỏ hàng, hóa đơn<br>- `ReportsPage`: Trực quan hóa dữ liệu phân tích doanh thu & vận hành |
| **Kiểm thử chính** | - Concurrency Test mở trùng bàn (DB Locking)<br>- Security Isolation Test giữa các chi nhánh<br>- Data Reconciliation Test (Đối soát OLTP vs OLAP) | - Data Quality validation tests<br>- Idempotent Load tests cho ETL<br>- End-to-End Workflow Test cho chu trình POS / Bi-a / Karaoke |

## Chạy local

Yêu cầu Java 25, Docker Compose và Node.js 22 LTS (22.12 trở lên) cho frontend.

### Chạy backend cùng PostgreSQL

```powershell
docker compose up --build postgres backend
```

Backend API được expose tại `http://localhost:8080`. Flyway chạy migration khi backend khởi động.

### Phát triển frontend bằng Vite

```powershell
cd frontend
npm install
npm run dev
```

Frontend chạy tại `http://localhost:5173` và proxy `/api` sang backend ở cổng 8080.

### Chạy toàn bộ bản Compose

```powershell
docker compose up --build
```

Frontend được phục vụ tại `http://localhost:3000`; `/api/**` được chuyển tiếp tới Spring Boot.

ETL hiện là khung TODO nên không tự khởi chạy cùng các dịch vụ mặc định. Khi triển khai pipeline, có thể gọi riêng bằng profile `etl`:

```powershell
docker compose --profile etl run --rm etl
```

## Tài liệu

- [Architecture deliverables](docs/architecture/README.md)
- [System architecture](docs/architecture/04-system-architecture.md)
- [Frontend technology and integration](docs/technology/frontend.md)
- [API contracts](docs/architecture/06-api-contracts.md)
- [Data engineering and reporting](docs/architecture/09-data-engineering-and-reporting.md)
- [Testing and acceptance strategy](docs/architecture/10-testing-and-acceptance-strategy.md)
- [Architecture decisions and readiness](docs/architecture/11-implementation-readiness-and-decisions.md)
