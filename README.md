# Multi-Industry Management Platform

[![CI](https://github.com/TiepCB-lab/multi-industry-management-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TiepCB-lab/multi-industry-management-platform/actions/workflows/ci.yml)

Nền tảng quản lý đa ngành theo mô hình **Spring Boot Modular Monolith**, phục vụ doanh nghiệp nhiều chi nhánh. Repository được tổ chức thành backend, frontend và data pipeline để các thành viên có thể phát triển theo từng phần.

> **Trạng thái:** Các luồng đăng nhập, tài nguyên, đơn hàng, phiên, nhân sự và báo cáo đã kết nối backend. F17 sơ đồ mặt bằng đã được người dùng nghiệm thu trên working tree hiện tại. Báo cáo dùng dữ liệu batch ETL; lịch chạy và đối soát vẫn cần hoàn thiện. Xem [kết quả kiểm thử](docs/architecture/10-testing-and-acceptance-strategy.md).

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

Phiên đăng nhập và dữ liệu vận hành cần API backend. Một số thành phần demo cũ vẫn tồn tại trong source; không dùng chúng làm nguồn dữ liệu vận hành. Hướng dẫn sử dụng giao diện nằm tại [Frontend UI guide](docs/frontend-ui-guide.md), cần đối chiếu với trạng thái tích hợp hiện hành.

**Sơ đồ mặt bằng:** tại **Quản lý bàn/phòng → Sơ đồ → Tự bố trí**, kéo thả bàn/phòng, thêm các mốc cửa/quầy/tường, đổi kích thước hoặc hình dáng rồi lưu theo chi nhánh và khu vực qua backend. Người dùng bấm vị trí để mở luồng phục vụ theo quyền. [Tài liệu sơ đồ](docs/architecture/12-resource-floor-plans.md) mô tả lưu trữ và kiểm soát phiên bản.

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

Người phụ trách, thời hạn và trạng thái của từng công việc được theo dõi trên [board Trello](https://trello.com/b/VUG52uno). F17 đã được người dùng nghiệm thu; chuyển bàn/phòng là phạm vi mở rộng chưa triển khai. Trạng thái thẻ Trello có thể chưa đồng bộ với nghiệm thu.

## Chạy local

Yêu cầu Java 25, Docker Compose và Node.js 22 LTS (22.12 trở lên) cho frontend.

### Kiểm thử và CI

GitHub Actions chạy backend, frontend và data unit riêng khi push, mở/cập nhật pull request hoặc chạy thủ công. Backend dùng PostgreSQL 16 mới với database `mimp_test`, bật Flyway validation và kiểm tra các lớp test PostgreSQL thực sự được chạy; Surefire reports được lưu ngay cả khi test lỗi. JAR và frontend build được lưu khi job tương ứng thành công. Badge phản ánh `main` sau khi workflow được đưa lên nhánh đó.

Frontend, với Node.js 22:

```powershell
cd frontend
npm ci
npm run typecheck
npm test
npm run build
```

Backend: lệnh sau tạo một container test riêng, không dùng database ứng dụng. Cổng và tên container phải chưa được sử dụng. Các test ghi dữ liệu, vì vậy chỉ sử dụng database test có thể bỏ đi.

```powershell
docker run -d --rm --name mimp-ci-postgres -e POSTGRES_DB=mimp_test -e POSTGRES_USER=mimp_test -e POSTGRES_PASSWORD=mimp_test -p 127.0.0.1:55439:5432 postgres:16
docker exec mimp-ci-postgres pg_isready -U mimp_test -d mimp_test
$env:MIMP_TEST_POSTGRES_URL='jdbc:postgresql://127.0.0.1:55439/mimp_test'
$env:MIMP_TEST_POSTGRES_USER='mimp_test'
$env:MIMP_TEST_POSTGRES_PASSWORD='mimp_test'
$env:SPRING_DATASOURCE_URL=$env:MIMP_TEST_POSTGRES_URL
$env:SPRING_DATASOURCE_USERNAME='mimp_test'
$env:SPRING_DATASOURCE_PASSWORD='mimp_test'
$env:SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE='5'
$env:SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE='0'
$env:JAVA_TOOL_OPTIONS='-Duser.timezone=UTC'
cd backend
mvn --batch-mode --no-transfer-progress '-Dspring.flyway.validate-on-migrate=true' clean verify
cd ..
docker stop mimp-ci-postgres
```

Chờ `pg_isready` báo sẵn sàng trước khi chạy Maven. Không tái sử dụng URL hoặc credentials của môi trường vận hành. Trong CI, các migration được đối chiếu với `flyway_schema_history` sau khi test thành công. `dashboardMatchesMartAfterRealBatch` chỉ chạy khi có container ETL riêng đúng điều kiện của test; job backend thông thường báo rõ test này bị skip, không coi là bằng chứng batch ETL thật.

Data unit/fixture (Python 3.11 trên Linux):

```bash
cd data-platform
python -m pip install --only-binary :all: --require-hashes -r pipeline/requirements.lock
python -m unittest discover -s tests -v
```

Các bài data này dùng fixture/mock cho nhiều thao tác cơ sở dữ liệu; chúng không chứng minh batch ETL chạy và đối soát thành công trên PostgreSQL thật. Xem log và artifact của từng job trong tab **Actions**; test lỗi sẽ làm job thất bại.

Tạo cấu hình local bằng `Copy-Item .env.example .env`, sau đó đặt `POSTGRES_PASSWORD` và `JWT_SECRET` riêng trong `.env`. Khóa JWT cần đủ ít nhất 32 byte. Không chia sẻ hoặc commit `.env`. Điều chỉnh các biến cổng nếu cổng mặc định đã được ứng dụng khác sử dụng.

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

Frontend được phục vụ tại `http://localhost:5173`; `/api/**` được chuyển tiếp tới Spring Boot. Chạy frontend bằng Docker hoặc Vite tại một thời điểm vì cả hai cùng dùng cổng 5173.

Kiểm tra sau khi khởi động bằng `docker compose ps` và `Invoke-RestMethod http://localhost:8080/actuator/health`. PostgreSQL cần có trạng thái healthy và health API trả `UP`. Nếu backend không lên, xem `docker compose logs --tail=100 backend` để xác định lỗi kết nối hoặc migration. Trạng thái container và healthcheck chưa xác nhận luồng giao diện hoặc báo cáo hoạt động đầy đủ.

### Sao lưu và khôi phục PostgreSQL

Thực hiện trên PowerShell tại thư mục dự án khi container `postgres` đang chạy. Ví dụ sau dùng tên database `mimp_db` và user `postgres` mặc định trong `.env.example`. Thay bằng giá trị thực tế nếu bạn đã đổi.

```powershell
$postgresContainer = docker compose ps -q postgres
docker compose exec -T postgres pg_dump -U postgres -d mimp_db -Fc -f /tmp/mimp-backup.dump
docker cp "${postgresContainer}:/tmp/mimp-backup.dump" ./mimp-backup.dump
docker compose exec -T postgres rm /tmp/mimp-backup.dump
```

Giữ file dump ở nơi an toàn vì nó chứa dữ liệu ứng dụng. Để kiểm tra bản sao lưu, phục hồi vào một database mới, riêng biệt. Tên ví dụ `mimp_restore_check` phải chưa tồn tại.

```powershell
docker cp ./mimp-backup.dump "${postgresContainer}:/tmp/mimp-backup.dump"
docker compose exec -T postgres createdb -U postgres mimp_restore_check
docker compose exec -T postgres pg_restore -U postgres -d mimp_restore_check --no-owner --exit-on-error /tmp/mimp-backup.dump
docker compose exec -T postgres psql -U postgres -d mimp_restore_check -c "SELECT version, success FROM flyway_schema_history ORDER BY installed_rank;"
docker compose exec -T postgres rm /tmp/mimp-backup.dump
```

Đối chiếu dữ liệu quan trọng trên database phục hồi trước khi dùng bản sao lưu. Quy trình phục hồi thay thế database đang sử dụng cần lập kế hoạch dừng ghi và xác nhận bản sao lưu với nhóm.

### Kết quả kiểm tra bản chạy thử

Ngày 30/11/2026, mã tại commit `6eac59d` được build bằng Docker Compose với PostgreSQL 16 và volume mới. Hai image backend/frontend build thành công, backend trả health `UP`, frontend trả HTTP 200, proxy đến API bảo vệ trả 401 khi không có token. Flyway ghi nhận V1–V12 thành công. Backup dạng custom và restore vào database PostgreSQL mới đã được thử trên dữ liệu mẫu riêng. Backend khai báo phiên bản `0.0.1-SNAPSHOT`, frontend `0.1.0`; đây là thông tin build kiểm thử, chưa phải mã phiên bản phát hành được chốt.

Kết quả regression gần nhất và lỗi ETL còn tồn tại được ghi trong [chiến lược kiểm thử](docs/architecture/10-testing-and-acceptance-strategy.md). Thẻ nghiệm thu ba ngành trên Trello được chuyển sang hoàn thành nhưng checklist vẫn 0/3, cần đối chiếu lại trước khi coi là bằng chứng bàn giao.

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
