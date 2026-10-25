# Công nghệ frontend

## Định hướng và trạng thái hiện tại

Frontend dùng **React + TypeScript + Vite + Tailwind CSS**, tổ chức độc lập trong `frontend/`. Giao diện ưu tiên thao tác quản lý trên màn hình máy tính Windows, có bố cục thích ứng cho màn hình nhỏ.

Repo hiện có **bản trải nghiệm giao diện tương tác bằng dữ liệu mẫu**: các màn hình dùng chung một store, thay đổi được lưu trong trình duyệt và phản ánh giữa bàn/phòng, phiên, đơn hàng và báo cáo. Backend nghiệp vụ và analytics API chưa được nối vào các màn hình này. Đây là web SPA; repo chưa đóng gói ứng dụng Windows bằng Electron hoặc Tauri.

Xem [Hướng dẫn giao diện](../frontend-ui-guide.md) để chạy ứng dụng, khám phá các luồng và tiếp tục phát triển.

Trang bàn/phòng có thêm sơ đồ mặt bằng theo chi nhánh và tầng/khu vực. Editor dùng Pointer Events của trình duyệt để kéo thả, DOM/CSS để biểu diễn tài nguyên và SVG cho lưới; không thêm thư viện bản đồ địa lý hoặc canvas. Logic bố trí và validation ở `shared/lib/floorPlan.ts`; `FloorPlanView.tsx` giữ bản nháp, `saveFloorPlan` lưu demo và `NavigationGuardProvider` bảo vệ khi điều hướng nội bộ. Hướng tích hợp server được mô tả riêng tại [Resource floor plans](../architecture/12-resource-floor-plans.md).

## Vai trò các công nghệ

| Công nghệ | Vai trò trong repo |
| --- | --- |
| React, React DOM | Component và trạng thái giao diện |
| TypeScript | Kiểu dữ liệu nghiệp vụ, props và contract |
| Vite | Dev server, HMR và đóng gói tài nguyên vào `dist/` |
| Tailwind CSS 4 | Utility CSS, bố cục responsive, kết hợp stylesheet chung |
| React Router | Điều hướng giữa các màn hình, query string chọn đơn hàng |
| TanStack Query | Provider đã cấu hình; nền tảng cho query/mutation khi nối API |
| Axios | `apiClient` chung cho REST API `/api/v1` |
| Lucide React | Biểu tượng thống nhất cho điều hướng và thao tác |
| `clsx`, `tailwind-merge` | Hàm `cn` kết hợp class CSS |
| shadcn/ui | Đã có `components.json` và alias để bổ sung component khi cần |

Phiên bản khai báo nằm trong `frontend/package.json`, phiên bản cài đặt được khóa bởi `frontend/package-lock.json`. Bộ UI hiện tại là component do repo quản lý trong `shared/components/ui.tsx`; modal dùng phần tử HTML `dialog`. Việc có cấu hình shadcn/ui chưa đồng nghĩa đã cài Radix hoặc toàn bộ component shadcn.

## Cấu trúc mã nguồn

```text
frontend/src/
├── app/
│   ├── App.tsx                  # Providers và routes
│   └── WorkspaceLayout.tsx      # Sidebar, chọn chi nhánh, tìm kiếm, nhật ký, trợ giúp
├── modules/
│   ├── auth/                    # Trang vào bản trải nghiệm
│   ├── dashboard/               # Tổng quan vận hành
│   ├── resources/               # Bàn/phòng và trạng thái
│   ├── sessions/                # Phiên bi-a/karaoke
│   ├── orders/                  # POS, đơn hàng, thanh toán mô phỏng
│   ├── catalog/                 # Sản phẩm/dịch vụ
│   ├── reports/                 # Biểu đồ, so sánh, xuất CSV
│   ├── team/                    # Hồ sơ nhân sự và phân công chi nhánh
│   └── settings/                # Doanh nghiệp, giá/thuế, chi nhánh
├── shared/
│   ├── api/apiClient.ts         # Axios và ProblemDetail
│   ├── components/ui.tsx        # Button, Badge, Modal, StatCard, SearchInput...
│   ├── lib/utils.ts             # cn
│   └── store/
│       ├── model.ts             # Kiểu dữ liệu và phép tính demo
│       ├── seed.ts              # Sinh bộ dữ liệu mẫu
│       └── workspace.tsx        # Context, actions, lưu localStorage
├── index.css                    # Theme, component styles và responsive
└── main.tsx                     # React DOM entry
```

## Điều hướng và dữ liệu

Ứng dụng có sidebar theo nhóm công việc và thanh ngữ cảnh chọn chi nhánh. Các route chính: `/dashboard`, `/resources`, `/sessions`, `/orders`, `/catalog`, `/reports`, `/team`, `/settings`; `/login` là trang vào bản trải nghiệm. `/` và route không hợp lệ chuyển về `/dashboard`.

`WorkspaceProvider` cung cấp dữ liệu mẫu và thao tác qua `useWorkspace()`. Dữ liệu vận hành được lọc theo chi nhánh đang chọn. Danh mục sản phẩm và thông tin doanh nghiệp dùng chung; nhân sự có danh sách chi nhánh làm việc. Đây là cách tổ chức UI demo, chưa thực thi cách ly tenant hay phân quyền bảo mật.

Store lưu các snapshot cần thiết để minh họa nghiệp vụ: giá món trong dòng đơn hàng, đơn giá/block/thời gian tối thiểu của phiên, thuế suất của đơn. Báo cáo hiện tổng hợp từ đơn và phiên mẫu trong trình duyệt, chưa đọc Data Mart hoặc chạy ETL.

## API client và ranh giới backend

`src/shared/api/apiClient.ts` đã có:

- Base URL lấy từ `VITE_API_BASE_URL`, mặc định `/api/v1`; timeout 15 giây.
- Request interceptor đọc `access_token` và `active_branch_id`, gắn Bearer token và `X-Branch-Id` nếu có.
- Response interceptor lấy `detail`/`title` từ `ProblemDetail`, đưa nội dung lỗi vào `Error` với `cause` chứa phản hồi.
- Khi nhận 401: xóa token. **Chưa có luồng tự động chuyển trang đăng nhập/refresh token.**

`QueryClient` hiện có `staleTime` 60 giây, `refetchOnWindowFocus: false`, `retry: 1`. Các màn hình demo chưa gọi query/mutation tới backend. Khóa chi nhánh demo `mimp.workspace.branch` độc lập với `active_branch_id` của API client; bước tích hợp cần thống nhất nguồn ngữ cảnh và dùng ID thật do server trả về.

Khi nối Spring Boot:

1. Chốt DTO và endpoint theo [API contracts](../architecture/06-api-contracts.md); tách service/query hook theo module.
2. Thay các action demo bằng mutation API; đồng bộ lại query liên quan sau giao dịch.
3. Đưa tenant và chi nhánh vào query key để cache không trộn dữ liệu. Server kiểm tra quyền của người dùng đối với từng chi nhánh; header do client gửi chỉ là ngữ cảnh yêu cầu.
4. Dùng thời gian, trạng thái, giá chốt và tổng tiền server trả về. Đồng hồ và phép tính phía FE phục vụ hiển thị tạm tính.
5. Chống thao tác lặp và xung đột nhiều máy; thanh toán dùng `Idempotency-Key`, xác nhận kết quả cuối cùng từ server.
6. Bổ sung trạng thái loading, mất mạng, 401/403, lỗi validation, xung đột và retry có kiểm soát. Route guard chỉ cải thiện UX; backend thực thi RBAC và tenant isolation.

Không dùng dữ liệu demo, hồ sơ nhân sự mẫu hoặc giao diện thanh toán làm bằng chứng cho xác thực, phân quyền hay giao dịch thật.

## Chạy cục bộ và build

Dùng Node.js tương thích với trường `engines` của Vite; baseline của repo là Node.js 22.12 trở lên và npm.

```powershell
cd frontend
npm ci
npm run dev
```

Mở địa chỉ Vite hiển thị trong terminal, thường là `http://localhost:5173`. Bản trải nghiệm UI chạy độc lập khi backend chưa khởi động.

```powershell
npm run build
npm run preview
```

`build` chạy TypeScript check và Vite build; kết quả ở `frontend/dist/`. `preview` phục vụ bản build để xem cục bộ, không phải server triển khai production.

Vite proxy `/api` tới `http://localhost:8080`. Nginx trong `frontend/nginx.conf` phục vụ SPA và proxy `/api/` tới backend. Có thể đặt `VITE_API_BASE_URL` trong `.env.local` khi cần; mọi biến `VITE_*` đều xuất hiện trong bundle phía client, không chứa bí mật.

## Phân công trách nhiệm nhóm hai người (Cân đối 50/50)

Toàn bộ kiến trúc và giao diện người dùng (UI/Layout/Components) của 9 màn hình Frontend do **Thành viên 1** trực tiếp thiết kế và xây dựng. Nhằm đảm bảo cân đối khối lượng công việc tổng thể và phát huy thế mạnh của từng người, khối lượng công việc được phân bổ như sau:

| Thành viên | Thiết kế & Phát triển Frontend | Phạm vi Backend & Database | Phạm vi Data Platform | Đấu nối API Frontend (FE-BE Integration) |
| :--- | :--- | :--- | :--- | :--- |
| **Thành viên 1 (Lead Fullstack & Core Architecture)** | **Toàn quyền thiết kế & phát triển toàn bộ UI Frontend:**<br>- Hệ thống Layout (`WorkspaceLayout`, Sidebar, Branch Selector)<br>- Toàn bộ 9 màn hình UI: `LoginPage`, `DashboardPage`, `ResourcesPage` (kèm `FloorPlanView`), `CatalogPage`, `OrdersPage`, `SessionsPage`, `ReportsPage`, `TeamPage`, `SettingsPage`<br>- Quản lý trạng thái client `WorkspaceProvider` & theme Tailwind CSS | `tenant`, `identity`, `catalog`, `resource`, `configuration`<br>Tầng bảo mật JWT, ContextHolder, Flyway migration schema `public` | Phối hợp định nghĩa Source Data Schema contract giữa OLTP và OLAP | Đấu nối API các màn hình Quản lý/Hệ thống:<br>- `LoginPage`: Xác thực JWT, lưu token và chi nhánh<br>- `DashboardPage`: Số liệu ca làm việc & doanh thu<br>- `ResourcesPage` & `FloorPlanView`: Quản lý danh mục bàn/phòng và sơ đồ bàn<br>- `CatalogPage`: Quản lý danh mục món ăn/dịch vụ, giá<br>- `TeamPage` & `SettingsPage`: Quản lý nhân sự và cấu hình ngành FSM |
| **Thành viên 2 (Operations, Data Platform & Analytics Lead)** | Phối hợp trải nghiệm người dùng và tiếp nhận các màn hình vận hành | `session`, `order`, `payment`, `analytics`<br>Chống tương tranh mở bàn (Partial index, Row lock), hạch toán hóa đơn gộp | Thiết kế kho dữ liệu Star Schema tại schema `analytics`; toàn quyền xây dựng Python Batch ETL Pipeline (`data-platform/pipeline/`) | Đấu nối API các màn hình Vận hành/POS/Báo cáo:<br>- `SessionsPage`: Mở/đóng phiên bi-a/karaoke, đếm giờ server UTC, đổi bàn, tính tiền giờ<br>- `OrdersPage`: Giao diện POS bán hàng F&B, giỏ hàng, chốt thanh toán hóa đơn<br>- `ReportsPage`: Trực quan hóa dữ liệu từ Analytics Data Mart (biểu đồ doanh thu, top món, tỷ lệ khai thác bàn) |

Ứng dụng Windows đóng gói và mobile riêng là các bước phát triển tiếp theo. Các client cùng tiêu thụ REST API; không giả định component web có thể dùng nguyên trạng trong React Native.
