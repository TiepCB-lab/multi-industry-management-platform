# Multi-Industry Management Platform

Nền tảng quản lý đa ngành theo mô hình **Spring Boot Modular Monolith**, phục vụ doanh nghiệp nhiều chi nhánh. Repository được tổ chức thành backend, frontend và data pipeline để các thành viên có thể phát triển theo từng phần.

> **Trạng thái:** Backend và ETL đang được triển khai theo kiến trúc đã thiết kế. Frontend đã có bộ giao diện tương tác bằng dữ liệu mẫu, lưu tại trình duyệt; chưa kết nối xác thực và nghiệp vụ Spring Boot.

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Backend | Java 25, Spring Boot 4.1.x, Maven, Spring Data JPA, Spring Security, Flyway |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, React Router, TanStack Query, Axios |
| Database | PostgreSQL 16+; schema `public` cho OLTP và `analytics` cho báo cáo |
| Data pipeline | Python 3.11, SQLAlchemy, pandas; batch ETL theo thiết kế |
| Local orchestration | Docker Compose |

Chi tiết công nghệ frontend và cách kết nối với backend nằm ở [docs/technology/frontend.md](docs/technology/frontend.md).

## Trải nghiệm giao diện

Frontend có tổng quan kinh doanh, sơ đồ bàn/phòng, phiên sử dụng, POS và lịch sử đơn hàng, danh mục sản phẩm, báo cáo, nhân sự và cấu hình doanh nghiệp/chi nhánh. Luồng dùng thử: mở bàn → thêm món → chốt phiên/đơn → thanh toán mô phỏng → xem cập nhật báo cáo.

Dữ liệu mẫu được lưu bằng `localStorage`, có thể khôi phục trong **Cấu hình → Đặt lại dữ liệu mẫu**. Chạy riêng frontend để xem giao diện mà không cần backend. Hướng dẫn sử dụng và phạm vi tích hợp nằm tại [Frontend UI guide](docs/frontend-ui-guide.md).

**Sơ đồ mặt bằng:** tại **Bàn & phòng → Sơ đồ → Tự bố trí**, kéo thả bàn/phòng, thêm các mốc cửa/quầy/tường, đổi kích thước hoặc hình dáng rồi lưu riêng theo chi nhánh và tầng/khu vực. Nhân viên bấm trực tiếp vào vị trí để phục vụ; trạng thái dùng chung với POS. Bản demo lưu sơ đồ tại trình duyệt; [thiết kế tích hợp backend](docs/architecture/12-resource-floor-plans.md) mô tả lưu trữ, quyền chỉnh sửa và kiểm soát phiên bản.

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

Dự án được phân bổ cân bằng cho nhóm 2 thành viên. **Toàn bộ kiến trúc và giao diện người dùng (UI/Layout/Components) của 9 màn hình Frontend do Thành viên 1 trực tiếp thiết kế và xây dựng.** Nhằm đảm bảo cân đối khối lượng công việc tổng thể và phát huy thế mạnh của từng người, khối lượng công việc được phân chia cụ thể như sau:

| Hạng mục | Thành viên 1: Lead Fullstack & Core Architecture | Thành viên 2: Operations, Data Platform & Analytics Lead |
| :--- | :--- | :--- |
| **Trọng tâm chính** | Xây dựng toàn bộ giao diện Frontend, Kiến trúc nền tảng Backend, Bảo mật & Quản trị hệ thống | Vận hành phiên thời gian thực, Bán hàng POS, Thanh toán, Kho dữ liệu Star Schema & Đường ống ETL |
| **Phát triển Frontend UI** | **Toàn quyền thiết kế & xây dựng toàn bộ UI Frontend:**<br>- Hệ thống Layout (`WorkspaceLayout`, Sidebar, Branch Selector)<br>- Toàn bộ 9 màn hình UI: `LoginPage`, `DashboardPage`, `ResourcesPage` (kèm `FloorPlanView`), `CatalogPage`, `OrdersPage`, `SessionsPage`, `ReportsPage`, `TeamPage`, `SettingsPage`<br>- Quản lý trạng thái client `WorkspaceProvider` & theme Tailwind CSS | Phối hợp trải nghiệm người dùng và tiếp nhận các màn hình vận hành |
| **Backend Modules phụ trách** | - `tenant` & `identity`: Doanh nghiệp, chi nhánh, xác thực JWT, RBAC, User<br>- `catalog`: Danh mục món ăn/dịch vụ, nhóm hàng, chính sách giá<br>- `resource`: Quản lý bàn/phòng, loại tài nguyên, trạng thái bàn, sơ đồ FloorPlan<br>- `configuration`: Động cơ Bounded FSM theo ngành, kích hoạt nguyên tử bản cấu hình | - `session`: Phiên bi-a/karaoke thời gian thực, tính cước giờ UTC, liên kết 1-1 với Order, chống mở trùng bàn<br>- `order`: Đơn hàng F&B, giỏ hàng, thêm món, snapshot giá lịch sử<br>- `payment`: Thanh toán mô phỏng Idempotent, giải phóng tài nguyên<br>- `analytics`: Read-only REST API truy vấn báo cáo từ Data Mart |
| **Data Platform** | - Định nghĩa Source Data Schema contract giữa OLTP và OLAP | - Thiết kế toàn bộ kho dữ liệu Data Mart hình sao (Star Schema tại schema `analytics`)<br>- Xây dựng Python Batch ETL Pipeline (`data-platform/pipeline/`) tự động trích xuất tăng dần và nạp lũy thừa |
| **Đấu nối API Frontend (FE-BE Integration)** | Đấu nối API vào các màn hình Quản trị/Hệ thống:<br>- `LoginPage`: Đăng nhập, lưu JWT & `active_branch_id`<br>- `DashboardPage`: Đấu nối chỉ số tổng quan chi nhánh & doanh thu ca<br>- `ResourcesPage` & `FloorPlanView`: Đấu nối CRUD bàn/phòng, trạng thái và sơ đồ bàn<br>- `CatalogPage`: Đấu nối CRUD món ăn, dịch vụ, giá bán<br>- `TeamPage` & `SettingsPage`: Đấu nối quản lý nhân viên và cấu hình ngành | Đấu nối API vào các màn hình Vận hành/POS/Báo cáo:<br>- `SessionsPage`: Đấu nối mở/kết thúc phiên bi-a/karaoke, đếm giờ real-time từ server UTC, đổi bàn, tính tiền giờ<br>- `OrdersPage`: Đấu nối POS gọi món F&B, giỏ hàng, hóa đơn gộp (Bill)<br>- `ReportsPage`: Đấu nối API báo cáo phân tích, vẽ biểu đồ doanh thu, top món bán chạy, tỷ lệ khai thác bàn |
| **Kiểm thử chính chịu trách nhiệm** | - Security Isolation Test (cách ly dữ liệu giữa các tenant/chi nhánh)<br>- Configuration & FSM Transition Validation Test<br>- Data Reconciliation Test (Đối soát số liệu OLTP vs OLAP) | - Concurrency Test chống mở trùng bàn (DB Locking 20 luồng)<br>- Payment Idempotency Test (chống thanh toán trùng)<br>- Data Quality Checks & Idempotent Load Tests cho Python ETL |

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

Mở `/dashboard` để vào không gian làm việc hoặc `/login` để xem trang chào mừng trải nghiệm. Không cần nhập tài khoản trong chế độ demo. Build bằng `npm run build`.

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
- [Frontend UI guide](docs/frontend-ui-guide.md)
- [API contracts](docs/architecture/06-api-contracts.md)
- [Data engineering and reporting](docs/architecture/09-data-engineering-and-reporting.md)
- [Testing and acceptance strategy](docs/architecture/10-testing-and-acceptance-strategy.md)
- [Architecture decisions and readiness](docs/architecture/11-implementation-readiness-and-decisions.md)
