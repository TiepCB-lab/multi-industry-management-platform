# Hướng dẫn chạy Seed dữ liệu mẫu & Danh sách tài khoản kiểm thử UI

Script [`backend/scripts/seed_reporting_demo.sql`](seed_reporting_demo.sql) cung cấp bộ dữ liệu mẫu hoàn chỉnh cho **cả 3 ngành kinh doanh** (F&B, Bi-a, Karaoke), **System Admin**, **hồ sơ nhân viên**, **sơ đồ mặt bằng (F17)**, **doanh nghiệp chờ cấp Owner (ADMIN.3)**, **nhật ký quản trị (ADMIN.4)** và **1 năm dữ liệu báo cáo/phân tích (F13–F15)**.

> **Cảnh báo an toàn:** Tuyệt đối **không** chạy script này trên môi trường production. Script có cơ chế chặn mặc định (chỉ chấp nhận tên database kết thúc bằng `_test` hoặc `_demo`, hoặc `mimp_db` cục bộ khi bật cờ tường minh) và chặn chạy lặp. Spring profile `production`/`prod` (`ProductionSecurityGuard`) cũng từ chối khởi động nếu bất kỳ tài khoản mẫu nào còn ở trạng thái `ACTIVE`.

---

## 1. Danh sách tài khoản mẫu

Mật khẩu chung cho toàn bộ tài khoản mẫu sau khi chạy seed: **`Password123!`**

| Nhóm / Ngành | Tên đăng nhập | Vai trò | Doanh nghiệp / Phạm vi | Tính năng chính để kiểm thử |
|---|---|---|---|---|
| **Nền tảng** | `sysadmin` | `ROLE_SYSTEM_ADMIN` | System Tenant (`__MIMP_SYSTEM__`) | Toàn bộ Admin Portal (`/admin/dashboard`, `/admin/tenants`, `/admin/owners`, `/admin/audit`, `/admin/health`), tạo doanh nghiệp + Owner, cấp Owner cho `DEMO_NO_OWNER`, đình chỉ/kích hoạt, đặt lại mật khẩu/mở khóa Owner |
| **F&B** | `fnbowner` | `ROLE_BUSINESS_OWNER` | Chuỗi Ẩm Thực Đất Việt (3 chi nhánh) | Quản lý đa chi nhánh, danh mục, sơ đồ mặt bằng, nhân viên & cấp tài khoản từ hồ sơ chờ, cấu hình, báo cáo 1 năm |
| **F&B** | `fnbmanager` | `ROLE_BRANCH_MANAGER` | Chi nhánh Hồ Gươm | Quản lý phạm vi 1 chi nhánh, bàn ăn, nhân sự thuộc chi nhánh, kiểm tra giới hạn RBAC (không vào `/settings`, `/admin`) |
| **F&B** | `fnbcashier` | `ROLE_CASHIER` | Chi nhánh Hồ Gươm | Bán hàng tại bàn/mang đi, chuyển bàn (F18), chốt đơn, thanh toán & in hóa đơn |
| **Bi-a** | `biaowner` | `ROLE_BUSINESS_OWNER` | Hệ Thống Bi-a Victory (3 chi nhánh) | Bảng giá theo giờ, bàn bi-a & sơ đồ mặt bằng, quản lý nhân sự, cấu hình, báo cáo 1 năm |
| **Bi-a** | `biamanager` | `ROLE_BRANCH_MANAGER` | Victory Quận 1 | Mở/chuyển/kết thúc phiên bi-a, quản lý chi nhánh Q1, kiểm tra phân quyền Manager |
| **Bi-a** | `biacashier` | `ROLE_CASHIER` | Victory Quận 1 | Mở phiên chơi bi-a, gọi món kèm phiên, chuyển bàn/phiên trên cùng hóa đơn (F18), thanh toán |
| **Karaoke** | `karaokeowner` | `ROLE_BUSINESS_OWNER` | Karaoke Ánh Sao (2 chi nhánh) | Bảng giá phòng VIP, phòng hát & sơ đồ mặt bằng, quản lý nhân sự, cấu hình, báo cáo 1 năm |
| **Karaoke** | `karaokemanager` | `ROLE_BRANCH_MANAGER` | Ánh Sao Hải Châu | Vận hành phòng Karaoke, quản lý chi nhánh Hải Châu |
| **Karaoke** | `karaokecashier` | `ROLE_CASHIER` | Ánh Sao Hải Châu | Mở phiên phòng VIP, gọi đồ ăn/thức uống, chuyển phòng, chốt giờ & thanh toán |

### Dữ liệu bổ sung có sẵn trong seed
- **Doanh nghiệp chờ cấp Owner:** `DEMO_NO_OWNER` (*Quán Mẫu Chờ Cấp Owner*) — dùng để kiểm thử luồng **Cấp tài khoản Owner** trong `/admin/tenants` → *Chi tiết*.
- **Hồ sơ nhân viên chờ cấp tài khoản:** Mỗi doanh nghiệp có 1 hồ sơ *Thu ngân* đang hoạt động chưa gắn tài khoản trong `/team` để kiểm thử tạo tài khoản từ hồ sơ.
- **Khu vực & Sơ đồ mặt bằng:** Chi nhánh đầu tiên của cả 3 ngành đã có sẵn khu vực và sơ đồ mặt bằng (`Tầng 1 - Sảnh chính`, `Khu Pool & Carom`, `Khu Phòng VIP`).
- **Nhật ký quản trị & Báo cáo:** 3 bản ghi mẫu trong `admin_audit_logs` và 365 ngày dữ liệu trong `orders`, `sessions`, `payments`, `analytics.fact_*`.

---

## 2. Điều kiện tiên quyết

- PostgreSQL đã chạy và backend đã áp dụng đủ migration Flyway **V1–V22** (có thể kiểm tra tại `GET /api/v1/admin/health` hoặc bảng `flyway_schema_history`).
- Chạy các lệnh bên dưới từ **thư mục gốc của dự án** (`multi-industry-management-platform`).

---

## 3. Cách chạy Seed

### Cách 1 (Khuyên dùng): Chạy trên database demo/test riêng (`mimp_demo`)

Phù hợp để kiểm thử tách biệt hoàn toàn với database làm việc hiện tại.

**PowerShell (Windows):**
```powershell
# 1. Tạo database demo mới trên container postgres (chỉ chạy 1 lần)
docker exec mimp_postgres psql -U postgres -c "CREATE DATABASE mimp_demo;"

# 2. Áp dụng toàn bộ migration hiện hành V1–V23 vào mimp_demo (hoặc khởi động backend trỏ POSTGRES_DB=mimp_demo)
# 3. Nạp dữ liệu mẫu vào mimp_demo
Get-Content -Raw backend\scripts\seed_reporting_demo.sql | docker exec -i mimp_postgres psql -v ON_ERROR_STOP=1 -U postgres -d mimp_demo
```

**Bash / macOS / Linux:**
```bash
psql -v ON_ERROR_STOP=1 -d "$MIMP_DEMO_DATABASE_URL" -f backend/scripts/seed_reporting_demo.sql
```

### Cách 2: Chạy trực tiếp trên database Docker Compose cục bộ (`mimp_db`)

> **Lưu ý:** Nếu bạn đã tạo sẵn tài khoản `sysadmin` trên `mimp_db` (ví dụ qua `AdminBootstrapCommand`), script sẽ **giữ nguyên** tài khoản `sysadmin` hiện có (`ON CONFLICT (username) DO NOTHING`) và không đổi mật khẩu của nó. Các tài khoản `fnbowner`, `biaowner`, `karaokeowner` (và manager/cashier) sẽ được tạo mới với mật khẩu `Password123!`.

**PowerShell (Windows):**
```powershell
docker compose up -d postgres backend frontend
Get-Content -Raw backend\scripts\seed_reporting_demo.sql | docker exec -i -e PGOPTIONS="-c mimp.allow_local_dev_seed=true" mimp_postgres psql -v ON_ERROR_STOP=1 -U postgres -d mimp_db
```

**Bash / macOS / Linux:**
```bash
PGOPTIONS="-c mimp.allow_local_dev_seed=true" docker exec -i -e PGOPTIONS mimp_postgres \
  psql -v ON_ERROR_STOP=1 -U postgres -d mimp_db < backend/scripts/seed_reporting_demo.sql
```

---

## 4. Xử lý khi gặp lỗi thường gặp

| Thông báo lỗi | Nguyên nhân & Cách xử lý |
|---|---|
| `Sample data requires a database name ending in _test or _demo...` | Bạn đang chạy vào database không kết thúc bằng `_test`/`_demo` và chưa bật cờ `mimp.allow_local_dev_seed=true`. Dùng Cách 1 hoặc thêm `PGOPTIONS="-c mimp.allow_local_dev_seed=true"` ở Cách 2 (chỉ trên máy local). |
| `System tenant not found; run Flyway migrations V1-V22 before seeding` | Database chưa chạy migration Flyway tới V22. Khởi động backend trước để Flyway migrate đủ V1–V22 rồi chạy lại seed. |
| `Reporting demo data already exists in this database` | Dữ liệu mẫu đã tồn tại (script tự chặn chạy lặp để tránh trùng dữ liệu). Nếu muốn nạp lại từ đầu trên database demo/test riêng, hãy tạo lại database mới rồi chạy Flyway + seed. |
