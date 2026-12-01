# F00 — Environment and Runtime Baseline

**Trạng thái 01/12/2026:** VERIFIED theo phê duyệt của người dùng, với AC07 `ACCEPTED WITH EXCEPTION`. Baseline chưa được commit; chưa kích hoạt F01. Ba file tạm còn lại cần cleanup sau; theo dõi [KNOWN_ISSUES](KNOWN_ISSUES.md).

## Phạm vi và điều kiện

Xác lập môi trường có thể lặp lại, build, startup, migration, health, frontend, proxy và baseline test; không sửa nghiệp vụ, không chạy ETL thật và không nghiệm thu chức năng F01+. Sử dụng Java 25, Node 22 LTS >=22.12 (khác Node 24 hiện có), npm theo lockfile, Docker Compose v2, PostgreSQL 16 và Python 3.11 nếu chạy test pipeline. Ghi versions, OS, commit, diff và cổng trước khi chạy. Secrets tạo riêng, không commit hoặc ghi vào log. Xem [README](../../README.md), [Compose](../../docker-compose.yml), [test strategy](../architecture/10-testing-and-acceptance-strategy.md).

Compose hiện dùng tên container cố định `mimp_postgres`, `mimp_backend`, `mimp_frontend`, volume `pgdata` và cổng mặc định; `-p` đơn thuần không đủ cách ly. Không dùng `docker compose up` mặc định để kiểm thử trên máy có dữ liệu, không dùng `down -v`, reset hay clean. Kiểm tra `docker ps -a`, ports và container name trước mọi startup; nếu xung đột chọn cổng/tên test khác, không dừng dịch vụ của người dùng. Cấu hình `.env` hiện có là dữ liệu người dùng, không ghi đè.

## Database kiểm thử riêng: phương án đề xuất

Sau khi quyền Docker hoạt động, tạo PostgreSQL container mới với tên duy nhất `mimp-f00-postgres-<suffix>`, cổng host loopback chưa sử dụng, database `mimp_f00_test`, user/password test riêng và volume mới riêng có tên dễ nhận biết. Không bind tới `pgdata` hoặc database đang dùng. Ghi container ID, port, database/user, image version và chứng minh đích bằng `SELECT current_database(), current_user, inet_server_addr(), inet_server_port();` trước khi chạy mọi lệnh ghi; xác nhận container inspect/port mapping trỏ đúng container test. Password chỉ đặt trong môi trường local, không đưa vào log. Không chạy các lệnh dưới nếu chưa xác nhận đích test.

Ví dụ tạo mới trong PowerShell, sau khi xác nhận tên và cổng trống (giá trị thay thế phải khác instance hiện hữu):

```powershell
$f00Name = 'mimp-f00-postgres-unique'
$f00Port = 55432
$f00Password = Read-Host 'Mật khẩu PostgreSQL test riêng'
docker run -d --name $f00Name -e POSTGRES_DB=mimp_f00_test -e POSTGRES_USER=mimp_f00 -e "POSTGRES_PASSWORD=$f00Password" -p "127.0.0.1:${f00Port}:5432" postgres:16-alpine
docker exec $f00Name pg_isready -U mimp_f00 -d mimp_f00_test
docker exec $f00Name psql -U mimp_f00 -d mimp_f00_test -c 'SELECT current_database(), current_user, inet_server_addr(), inet_server_port();'
```

Container này dùng writable layer riêng, không gắn volume người dùng; lưu ID để nhận diện. Cleanup chỉ thực hiện sau khi nhóm xác nhận không cần kết quả, kiểm tra chính xác tên/ID test và tránh mọi volume/container khác. Không đưa password thật vào báo cáo. `Read-Host` ví dụ hiển thị khi nhập; chỉ dùng secret test tạm thời và phiên làm việc an toàn.

## Build và khởi động đề xuất

Sau khi xác nhận DB test healthy và đúng đích, trong shell backend riêng:

```powershell
$env:SPRING_DATASOURCE_URL = 'jdbc:postgresql://127.0.0.1:55432/mimp_f00_test'
$env:SPRING_DATASOURCE_USERNAME = 'mimp_f00'
$env:SPRING_DATASOURCE_PASSWORD = '<test-only-password>'
$env:JWT_SECRET = '<test-only-secret-at-least-32-bytes>'
$env:SPRING_FLYWAY_VALIDATE_ON_MIGRATE = 'true'
Set-Location backend
.\mvnw.cmd -B -DskipTests package
.\mvnw.cmd spring-boot:run
```

Điều chỉnh port theo container test thực tế. Kiểm tra cấu hình test override có hiệu lực trong log; nếu không, dừng và ghi blocker, không sửa checksum. `V6__seed_demo_data.sql` tự nạp fixture vào DB test. Sau startup: `Invoke-RestMethod http://localhost:8080/actuator/health` kỳ vọng `status=UP`, sau khi xác nhận cổng 8080 thực sự thuộc tiến trình test mới, không nhầm service đang chạy.

Kiểm tra Flyway trên đúng DB test:

```powershell
docker exec $f00Name psql -U mimp_f00 -d mimp_f00_test -c 'SELECT installed_rank, version, description, success FROM flyway_schema_history ORDER BY installed_rank;'
```

Đối chiếu danh sách file V1–V13 hiện tại với history, tất cả thành công, không thiếu/bất thường; ghi checksum validation thành công từ log startup với validation bật. Khởi động lại cùng DB test để kiểm tra validate và không apply lặp. Lịch sử chỉ kiểm tra trạng thái apply, không tự chứng minh checksum. Nếu migration hoặc checksum lỗi: dừng, lưu log và báo; tuyệt đối không `repair`, `clean` hoặc thay đổi migration/history ngoài phạm vi được phê duyệt.

Frontend trong shell riêng tại `frontend` sau khi xác nhận Node 22 và cổng 5173 trống: `npm ci`, `npm run build`, `npm run dev`. `npm ci` thay `node_modules`, chỉ dùng khi đã chấp nhận thay dependencies local; có thể dùng cài đặt sẵn để kiểm tra sơ bộ nhưng không coi là tái lập sạch. Vite proxy `/api` tới `localhost:8080` theo `vite.config.ts`; mở `/login`, kiểm tra HTTP 200, request `/api/v1/...` đi tới backend test, endpoint bảo vệ không token trả 401. Ghi request/response không chứa token và đối chiếu log server. Compose là đường chạy bổ sung: chỉ sau khi chuẩn bị cấu hình cách ly riêng (tên container, ports, volume, secrets) và review, chạy `docker compose ... config`, `docker compose ... up --build`, `docker compose ... ps`; Nginx proxy `/api/` theo `frontend/nginx.conf`. Không chạy Compose mặc định vào dữ liệu cũ.

## Baseline test

- Frontend: `npm run build`; `node --test tests/*.test.cjs`. Ghi kết quả, cảnh báo và test mock; xác nhận cổng WebSocket test.
- Backend: chỉ sau khi xác định từng suite và xác nhận `MIMP_TEST_POSTGRES_URL`, `MIMP_TEST_POSTGRES_USER`, `MIMP_TEST_POSTGRES_PASSWORD` trỏ tới DB test riêng, chạy từ `backend` `./mvnw.cmd -B test`. Đồng thời xác nhận `SPRING_DATASOURCE_*` vẫn trỏ đúng DB test vì có test khởi tạo Spring không dùng các biến `MIMP_TEST_*`. Đảm bảo `MIMP_DASHBOARD_ETL_CONTAINER` không được đặt trước khi chạy: test batch thật có điều kiện riêng và nằm ngoài F00. Một số test có điều kiện môi trường; ghi số pass/fail/skip, kiểm tra log và test report, không coi skip là pass. Test integration có thể ghi/xóa dữ liệu test; không dùng cấu hình mặc định `mimp_db`.
- Data Platform: từ `data-platform`, trong Python environment đã cài dependencies test: `python -m unittest discover -s tests`. Đọc `data-platform/tests/README.md` và test để xác định biến DB; chỉ bật integration khi có DB test riêng đã xác nhận. Ghi fixture/skip và không coi fixture là batch thật.
- Bằng chứng lịch sử và baseline phiên audit: [CURRENT_STATE](CURRENT_STATE.md). Chạy F00 không tự xóa dữ liệu DB test hoặc browser storage; xử lý tồn tại phải được xác nhận riêng.

## Acceptance criteria

| ID | Expected Result | Actual Result | Evidence | Status |
|---|---|---|---|---|
| F00-AC01 | Môi trường, phiên bản, working tree, secrets và ports được ghi; DB test mới tách biệt, chứng minh đích và không chạm dữ liệu đang dùng. | Đã xác nhận môi trường và DB test riêng. | Preflight, inspect/SQL bên dưới. | PASS |
| F00-AC02 | Backend và frontend build thành công trên phiên bản hỗ trợ. | Maven và frontend Node 22 build thành công. | Maven exit 0; Node 22/npm ci/build exit 0. | PASS |
| F00-AC03 | Flyway áp dụng V1–V13 thành công trên DB mới, validation bật; restart cùng DB không lỗi và không apply lặp. | 13 migration thành công, validate và restart đạt. | History và log validate bên dưới. | PASS |
| F00-AC04 | Backend test thực sự chạy và `/actuator/health` trả UP trên tiến trình test. | Health UP, suite backend chạy với DB test. | PID/container F00; Maven suite exit 0. | PASS |
| F00-AC05 | Frontend startup thành công, `/login` trả 200, `/api` qua proxy đến backend test, API bảo vệ không token trả 401. | Login 200, health UP, API trực tiếp và qua proxy 401. | Test network namespace riêng. | PASS |
| F00-AC06 | Ba lệnh build/test frontend, Maven test và Python unittest nêu trên chạy thành công; test PostgreSQL có điều kiện được bật trên DB test; số pass/fail/skip và lý do được ghi. Test batch dashboard thật ngoài F00 được phép skip có ghi nhận; mọi skip hoặc lỗi khác cần reviewer quyết định trước khi gate đạt. | FE 52/52; BE 91 pass, 1 skip; Python 75/75. | Các lệnh exit 0, reports và nhật ký bên dưới. | PASS |
| F00-AC07 | Quy trình khởi động lại và cách ly cleanup có thể lặp lại, không mất dữ liệu người dùng; Compose riêng nếu chọn đường Compose. | Restart DB/backend, bản ghi tenant mẫu không đổi; container/volume test đã xóa, dịch vụ cũ giữ trạng thái. Ba file tạm còn lại được người dùng chấp nhận ngoại lệ ngày 01/12/2026; cleanup chưa hoàn tất. | Inspect/SQL và so sánh trước/sau bên dưới; Compose không được chọn; kiểm tra file tại phần quyết định. | ACCEPTED WITH EXCEPTION |

Reviewer xác nhận từng AC và [DoD](DEFINITION_OF_DONE.md); nếu điều kiện môi trường hoặc test thất bại, giữ F00 BLOCKED/PARTIAL, ghi rõ bằng chứng, không tự khởi động F01.

## Nhật ký thực thi 30/11/2026

- HEAD `8eca0c4`, working tree trước phiên có thay đổi sẵn `.env.example`, `README.md`, `docker-compose.yml`, `frontend/package-lock.json`, `frontend/vite.config.ts`; không chỉnh các file này. Windows 11; Java 25.0.4.1, Maven host 3.9.12, wrapper 3.10.0, Docker 29.1.3, Compose v5.0.0-desktop.1. Host Node 24.11.1 không đúng yêu cầu; test dùng `node:22-alpine` v22.23.5/npm 10.9.9. Python test dùng `python:3.11-slim` 3.11.18.
- Docker mặc định trong sandbox bị từ chối pipe; kiểm tra ngoài sandbox exit 0. `docker ps -a` cho thấy `mimp_postgres` dùng host 5433, `mimp_backend` dùng 8080; PID node hiện hữu chiếm 5173. Không dừng các dịch vụ đó. `AGENTS.md` bị exclude bởi `/AGENTS.md` trong `.git/info/exclude`; đã gỡ riêng dòng đó, file hiện untracked.
- DB mới: `docker run ... --name mimp-f00-postgres-20261130 -p 127.0.0.1:55432:5432 --mount type=volume,source=mimp-f00-pgdata-20261130,target=/var/lib/postgresql/data postgres:16-alpine`, exit 0; container ID `4cb6d87bbc4bd3cd5890d21b85ef0767fd1ff132909c62c3b862e2b0fa691158`. `docker inspect` xác nhận đúng volume và loopback mapping. `pg_isready` exit 0; `psql -h 127.0.0.1 ... SELECT current_database(),current_user,inet_server_addr(),inet_server_port()` exit 0: `mimp_f00_test`, `mimp_f00`, `127.0.0.1`, `5432` trong container. Host JDBC `jdbc:postgresql://127.0.0.1:55432/mimp_f00_test`; Spring profile `default`; `SPRING_DATASOURCE_*` và `MIMP_TEST_POSTGRES_*` cùng trỏ test DB, Flyway validate bật, không đặt `MIMP_DASHBOARD_ETL_CONTAINER`; secrets chỉ cho test.
- `backend/.\\mvnw.cmd -B -DskipTests package`: sandbox exit 1 do không ghi được Maven cache lock; chạy ngoài sandbox exit 0 `BUILD SUCCESS`. Cảnh báo repository metadata 401/timeout không chặn build. Java JAR `--server.port=18080`, Flyway validation true, exit chưa có khi server chạy; health `UP`. Lịch sử V1–V13 13/13 success. Dừng có chủ đích bằng Ctrl+C exit 1; chạy lại cùng DB: log `Successfully validated 13 migrations`, `Schema ... up to date`; health `UP`.
- Frontend: `docker run ... node:22-alpine` copy source read-only vào tmpfs, `npm ci && npm run build && node --test tests/*.test.cjs`. Lần đầu exit 1 vì tmpfs mặc định noexec (`tsc: Permission denied`); `--tmpfs /work:exec` exit 0, 52 pass/0 fail/0 skip. Không thay `node_modules` của workspace. `npm ci` báo một high; `npm audit` exit 1, xem KI-10.
- Vite startup riêng ở host loopback 15173: `/login` HTTP 200. Để kiểm tra proxy thực mà không dùng cổng 8080/5173 hiện hữu, chạy JAR vừa build trong `mimp-f00-backend-20261130` chia sẻ network namespace với PostgreSQL test, JDBC `127.0.0.1:5432/mimp_f00_test`; Vite Node 22 trong cùng namespace dùng nguyên `vite.config.ts`. Script [f00-proxy-check.cjs](../../frontend/scripts/f00-proxy-check.cjs) exit 0: login 200, health UP, API trực tiếp 401 và qua `/api` 401. Đây là network test riêng, không phải E2E nghiệp vụ trên browser.
- Backend suite: `mvnw.cmd -o -B -Dspring.test.context.cache.maxSize=4 -Duser.timezone=UTC test`, test DB như trên, exit 0, 92 phát hiện/91 pass/0 fail/0 error/1 skip. Skip `dashboardMatchesMartAfterRealBatch` do opt-in ETL thật nằm ngoài F00. Report tại `backend/target/surefire-reports/`; một lần đọc log bị SonarQube chặn do thông tin nhạy cảm, lần xác nhận mã thoát lọc log. Data-platform `python -m unittest discover -s tests` trên Python 3.11 và dependencies từ requirements, exit 0: 75 pass, 0 fail/skip; test dùng fixture/mock, không chứng nhận batch thật.
- `docker stop` backend F00 và `docker restart` PostgreSQL F00 exit 0; ngay sau restart `pg_isready`/`psql` trả lỗi do server đang khởi động, lần kiểm tra tiếp theo exit 0, history 13/13 còn nguyên. `docker start` backend F00 exit 0, health `UP`. Hai container và volume test được giữ để review; chưa thực hiện cleanup, không chạy `down -v`, drop hay reset. Compose không được chọn để tránh tên/volume cố định.

## Final verification — 30/11/2026

- HEAD `8eca0c4756d686889c9e65db5954e551c7003d24`; trước phiên đã sửa `.env.example`, `README.md`, `docker-compose.yml`, `frontend/package-lock.json`, `frontend/vite.config.ts`; `AGENTS.md` untracked. Trong lockfile sáu thay đổi `peer: true` có sẵn trước phiên, chỉ ba dòng version/resolved/integrity của `follow-redirects` là bản vá F00.
- PostgreSQL test `mimp_f00_test`, `mimp_f00`, host loopback port 55432, container `4cb6d87bbc4bd3cd5890d21b85ef0767fd1ff132909c62c3b862e2b0fa691158`, volume `mimp-f00-pgdata-20261130`. `docker exec ... psql ... SELECT id,code,industry_type,status FROM tenants WHERE id = '<demo-id>'` exit 0 trước và sau `docker stop` backend, `docker restart` DB, `pg_isready` và `docker start` backend (các thao tác cuối exit 0): `11111111-1111-1111-1111-111111111111|PHO_CAFE_PHO_CO|FNB_RESTAURANT|ACTIVE`. Đây là tenant mẫu từ V6, không chỉ schema history. Backend log sau restart validate 13 migrations và báo started; proxy health UP.
- Advisory [GHSA-mrwp-f3q8-3g9p](https://github.com/advisories/GHSA-mrwp-f3q8-3g9p): custom credential header có thể lộ khi dùng sensitiveHeaders từ realm khác và redirect cross-origin; advisory nêu Axios 1.20.0 không tái hiện trong kiểm tra của họ, không chứng minh mọi cấu hình đều an toàn. `npm explain follow-redirects`: root → axios 1.20.0 → follow-redirects 1.16.1; audit cũ exit 1, high. Cập nhật lock duy nhất package này lên 1.16.3 trong khoảng `^1.16.0`; Node 22.23.5/npm 10.9.9, `npm ci`, `npm explain`, `npm audit`, `npm run build`, `node --test tests/*.test.cjs` và `node scripts/f00-proxy-check.cjs` trong container cách ly exit 0; audit 0, FE 52 pass/0 fail/0 skip, proxy 200/UP/401/401. Một test Vite báo port WebSocket 24678 đang dùng trong test namespace; không đổi kết quả test, KI-08 còn theo dõi.
- Proxy script được chuyển sang [frontend/scripts/f00-proxy-check.cjs](../../frontend/scripts/f00-proxy-check.cjs), đã chạy lại sau khi thêm kiểm tra cổng; không chứa secret. Tái lập: chuẩn bị DB riêng như phần trên, chạy backend JAR trong network namespace DB test với `SPRING_DATASOURCE_URL=jdbc:postgresql://127.0.0.1:5432/mimp_f00_test`, validation bật và credentials tạm riêng; chạy image Node 22 cùng namespace, copy frontend read-only vào tmpfs có exec, `npm ci`, rồi `node scripts/f00-proxy-check.cjs`. Không dùng database thật.
- Kiểm tra log thực tế bằng lọc pattern và che giá trị: backend có dòng Spring Security tạo mật khẩu development, nên cảnh báo Sonar là hợp lý; chưa có bằng chứng log này bị lộ ra ngoài công cụ hoặc phản ánh credentials production. Không sao chép log thô hoặc password vào tài liệu/Git. Graphify query/update đều exit 1 do CLI trỏ Python runtime cũ không tồn tại; cần khôi phục công cụ, không coi graph đã refresh.
- Trước cleanup: inspect xác nhận DB container/image/mount/port và backend `4cb113682c63e4644e3f6aa1f7fbe0d9b8927681804a3ba0b7a8d02327eb9eda` cùng network namespace DB, chỉ mount JAR read-only; `docker ps -a --filter volume=...` chỉ trả container PostgreSQL F00. DB chỉ có `mimp_f00_test`, `postgres`, `template1` trong danh sách kết nối. Container frontend tạm `confident_jennings` ID `221696afeb042363b9069abf80574e9eddaa2c0c1e5166c1af689c5af3c8fa3f`, image Node 22, cổng loopback 15173, mount frontend read-only và command trùng lần chạy F00 trước. User đã chấp thuận cleanup bổ sung container này; không dùng prune hay compose down.
- Cleanup: `docker stop confident_jennings` exit 0, Docker auto-remove; lần gọi `docker rm` ngay sau đó exit 1 vì removal đang tiến hành, kiểm tra lại xác nhận container đã biến mất. Đối chiếu lại ID và consumer volume, `docker stop`/`docker rm` backend và PostgreSQL F00 rồi `docker volume rm mimp-f00-pgdata-20261130`, lệnh cuối exit 0. Sau đó `docker ps -a`, `docker volume ls`, kiểm tra process F00 không thấy tài nguyên tương ứng; các container và volume khác vẫn có cùng ID/tên và trạng thái: `mimp_postgres` running healthy, `mimp_backend` running, `mimp_frontend` exited như trước. Không dùng prune hoặc reset.
- Cleanup file tạm: hệ thống từ chối lệnh `Remove-Item` ba file cụ thể theo policy mà không nêu thêm lý do, nên không thử cách khác. Cần kiểm tra và xóa thủ công nếu không cần: `backend/target/f00-proxy-check.cjs` (bản cũ đã chuyển), `backend/target/f00-package-lock-candidate.json` và `docs/technology/texput.log` (nếu tồn tại). Không xóa các file khác.
- Tài liệu học tập cá nhân cập nhật ví dụ persistence, `xelatex` exit 0 (có cảnh báo layout/bookmark rerun); tài liệu được Git exclude cục bộ. `git diff --check` exit 0; AGENTS đọc/scan pattern credential không phát hiện giá trị nhạy cảm, vẫn cần reviewer xem toàn văn trước khi chia sẻ.

## Final closure — 01/12/2026

- `Test-Path` lần lượt đối với `backend/target/f00-proxy-check.cjs`, `backend/target/f00-package-lock-candidate.json`, `docs/technology/texput.log` đều trả `True`. AC07 tiếp tục BLOCKED theo điều kiện review; container/volume đã xóa theo bằng chứng trên, không thử xóa file hay vượt policy. AC01–AC06 giữ kết quả kỹ thuật đã được reviewer chấp nhận; chưa VERIFIED.
- Tách phạm vi dự kiến commit dependency: lấy lockfile HEAD `8eca0c4756d686889c9e65db5954e551c7003d24` và chỉ thay version/resolved/integrity của `follow-redirects` 1.16.1 → 1.16.3, không chứa sáu dòng `peer` đã có trước. Trên Node 22.23.5/npm 10.9.9, kiểm tra bản dựng tạm này cùng `vite.config.ts` từ HEAD: `npm ci`, `npm run build`, `node --test tests/*.test.cjs` exit 0, 52 pass/0 fail/0 skip. Các kiểm tra không sửa working tree; không stage. Phép thử proxy F00 trước đó dùng `vite.config.ts` working tree có `port` và `strictPort`; nếu chỉ commit script mà không gồm thay đổi này, cần xét khác biệt runtime khi review.
- Ngày 01/12 `npm audit` trên cả bản lock tách riêng và working tree exit 1: 2 high liên quan `react-router`/`react-router-dom` 7.18.4, xem KI-15. Điều này cập nhật kết quả audit 0 tại thời điểm 30/11, không phủ nhận bản vá `follow-redirects`. Chưa sửa React Router ngoài phạm vi closure.
- Lần rà lịch sử: không thấy credential thật hay đường dẫn người dùng tuyệt đối theo các pattern đã kiểm tra; đây không phải secret scan toàn diện. Báo cáo F00 có định danh tài nguyên test, dữ liệu mẫu và lịch sử kiểm thử. Theo quyết định sau đó của người dùng, quy ước trong `AGENTS.md` đã được khái quát để chia sẻ; không đưa tài liệu cá nhân vào commit chung.

## Quyết định đóng F00 — 01/12/2026

Người dùng đã chấp thuận đóng F00 với ngoại lệ AC07 nếu ba file thỏa điều kiện; AC01–AC06 đã được người dùng chấp nhận trước đó. `git ls-files` không trả file nào; `git check-ignore` xác nhận hai file nằm dưới `target/`, file còn lại là `*.log`. Đã đọc/kiểm tra ba file theo pattern credential, bearer token, private key và đường dẫn hồ sơ người dùng: không phát hiện khớp; đây là kiểm tra có giới hạn, không chứng nhận tuyệt đối. Các file là script proxy cũ, lockfile candidate và log lỗi XeTeX; tìm kiếm tham chiếu trong frontend, backend source/config, pipeline và Compose không thấy chúng được dùng; `backend/.dockerignore` loại target. Không có bằng chứng chúng ảnh hưởng build/runtime. Chúng **vẫn tồn tại**, cleanup còn lại được theo dõi tại KI-12 và không thử vượt policy.

Advisory React Router được phân tích sơ bộ: source bootstrap dùng client `createRoot`/`BrowserRouter` và frontend được Nginx phục vụ tĩnh; chưa thấy SSR framework/RSC hoặc decoder framework bị mô tả. Đây là suy luận có giới hạn, không phải chứng nhận không thể khai thác; chưa phát hiện ảnh hưởng trực tiếp đến an toàn baseline. Nhiệm vụ đánh giá và cập nhật được ghi riêng tại KI-15.

Phạm vi source đã kiểm thử: HEAD cùng thay đổi working tree được liệt kê phía trên; proxy F00 dùng `frontend/vite.config.ts` có thay đổi sẵn. Một phép thử build/52 test riêng dùng HEAD cộng hunk follow-redirects, không có sáu dòng peer hoặc thay đổi Vite. Hai bằng chứng có phạm vi khác nhau, không khẳng định proxy đã được test với Vite HEAD. Không đưa các thay đổi có sẵn ngoài phạm vi vào commit trước khi được phê duyệt; chờ chốt phạm vi để lưu baseline. F01 chỉ được kích hoạt sau khi baseline được lưu và phạm vi commit được phê duyệt.
