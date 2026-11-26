# Multi-Industry Management Platform

Nền tảng quản lý đa ngành theo mô hình **Spring Boot Modular Monolith**, phục vụ doanh nghiệp nhiều chi nhánh. Repository được tổ chức thành backend, frontend và data pipeline để các thành viên có thể phát triển theo từng phần.

> **Trạng thái:** Đăng nhập JWT và một số màn hình đã kết nối API Spring Boot. Frontend vẫn kết hợp dữ liệu mẫu trong trình duyệt với dữ liệu server, đặc biệt tại POS, phiên, báo cáo và nhân sự. Pipeline ETL hiện có lỗi khi truy vấn `branches.city`; kết quả báo cáo từ mart chưa được nghiệm thu. Xem [kết quả kiểm thử](docs/architecture/10-testing-and-acceptance-strategy.md).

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

Frontend có tổng quan kinh doanh, sơ đồ bàn/phòng, phiên sử dụng, POS và lịch sử đơn hàng, danh mục sản phẩm, báo cáo, nhân sự và cấu hình doanh nghiệp/chi nhánh. Luồng vận hành và số liệu báo cáo cần được kiểm thử đầu cuối trước khi sử dụng thực tế.

Dữ liệu mẫu được lưu bằng `localStorage`, có thể khôi phục trong **Cấu hình → Đặt lại dữ liệu mẫu**. Phiên đăng nhập hiện cần API backend. Hướng dẫn sử dụng giao diện nằm tại [Frontend UI guide](docs/frontend-ui-guide.md), cần đối chiếu với trạng thái tích hợp hiện hành.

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

## Phân công trách nhiệm nhóm

| Thành viên | Phạm vi phụ trách chính |
| --- | --- |
| **Bảo Tiệp Cù** | Thiết kế và xây dựng giao diện React; backend xác thực, doanh nghiệp, danh mục, tài nguyên, đơn hàng, thanh toán, phiên sử dụng và cấu hình; tích hợp giao diện quản trị; kiểm thử bảo mật, đối soát và đóng gói bản phát hành. |
| **Âu Nguyễn** | Môi trường Docker, dữ liệu mẫu, schema analytics và pipeline ETL; API báo cáo và tích hợp các màn hình POS, phiên sử dụng, báo cáo; kiểm thử luồng vận hành, nghiệm thu và chuẩn bị báo cáo/demo. |

Người phụ trách, thời hạn và trạng thái của từng công việc được cập nhật trên [board Trello](https://trello.com/b/VUG52uno). Các thẻ sơ đồ mặt bằng trên server, chuyển bàn và quản lý nhân sự qua API đang là phần mở rộng, chưa xếp lịch.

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

Mở `/login` và đăng nhập bằng tài khoản có trong database backend. Sau khi đăng nhập, `/dashboard` yêu cầu phiên JWT. Build bằng `npm run build`.

### Chạy toàn bộ bản Compose

```powershell
docker compose up --build
```

Frontend được phục vụ tại `http://localhost:3000`; `/api/**` được chuyển tiếp tới Spring Boot.

ETL không tự khởi chạy cùng các dịch vụ mặc định. Có thể gọi riêng bằng profile `etl` để kiểm thử sau khi xử lý lỗi schema đã nêu:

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
