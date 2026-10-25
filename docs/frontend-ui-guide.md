# Bộ giao diện MIMP Workspace

Xem nhanh [bộ ảnh giao diện](frontend-preview/README.md): tổng quan, sơ đồ bàn/phòng, POS, báo cáo và danh mục.

## Phạm vi hiện tại

Frontend trong `frontend/` là ứng dụng React/TypeScript tương tác, ưu tiên thao tác trên trình duyệt Windows. Có thể chạy độc lập với backend. Các màn hình dùng chung một bộ dữ liệu mẫu có lưu trên trình duyệt; đây chưa phải bản kết nối Spring Boot, tài khoản thật hay dữ liệu kinh doanh thật.

Không cần nhập tên đăng nhập hoặc mật khẩu. `/login` là trang chào mừng và chọn chi nhánh của bản trải nghiệm. Chưa đóng gói Electron/Tauri hoặc ứng dụng mobile.

## Chạy giao diện

```powershell
cd frontend
npm install
npm run dev
```

Mở địa chỉ Vite in trong terminal, mặc định `http://localhost:5173/dashboard`. Nếu đã có `node_modules`, có thể bỏ bước cài đặt. `npm run build` kiểm tra TypeScript và tạo bản build trong `frontend/dist/`.

## Các màn hình

| Đường dẫn | Công việc chính | Thao tác hiện có |
| --- | --- | --- |
| `/login` | Vào không gian mẫu | Chọn chi nhánh và bắt đầu trải nghiệm |
| `/dashboard` | Xem tình hình chi nhánh hôm nay | KPI, doanh thu 7 ngày, trạng thái bàn/phòng, đơn gần đây, top sản phẩm, tạo đơn nhanh |
| `/resources` | Chọn nơi phục vụ khách | Sơ đồ mặt bằng tự bố trí hoặc dạng thẻ, chọn tầng/khu vực, tìm/lọc, nhận bàn, mở phiên, đặt trước đơn giản, bảo trì, thêm tài nguyên |
| `/sessions` | Theo dõi phiên tính giờ | Phiên đang chạy, mở/kết thúc phiên, cước tạm tính, lịch sử phân trang |
| `/orders` | Bán hàng và xử lý hóa đơn | Thực đơn, giỏ hàng, số lượng, chốt đơn, thanh toán mẫu, hủy có lý do, tải phiếu `.txt`, lịch sử phân trang |
| `/catalog` | Quản lý món và dịch vụ | Thêm/sửa sản phẩm, nhóm, đơn vị, giá, biểu tượng, trạng thái bán, dạng thẻ/bảng |
| `/reports` | Đánh giá hiệu quả kinh doanh | Kỳ 7/14/30 ngày, so sánh chi nhánh, doanh thu, thanh toán, sản phẩm, hiệu suất tài nguyên, xuất CSV |
| `/team` | Quản lý hồ sơ nhân sự mẫu | Thêm/sửa hồ sơ, vai trò dự kiến, chi nhánh làm việc, trạng thái hoạt động |
| `/settings` | Cấu hình doanh nghiệp | Thông tin chung, mẫu ngành, giá gợi ý, block/phút tối thiểu, thuế, xem trước cước, thêm chi nhánh, đặt lại demo |

Thanh điều hướng giữ tên module rõ ràng. Thanh trên có chọn chi nhánh, tìm kiếm nhanh `Ctrl + K`, nhật ký hoạt động và hướng dẫn. Màn hình nhỏ thu menu vào nút điều hướng; bảng rộng cuộn trong khung riêng.

## Các luồng dùng thử

### Tự bố trí sơ đồ bàn/phòng

1. Mở **Bàn & phòng → Sơ đồ**, chọn tầng/khu vực. Mỗi chi nhánh có bố trí riêng; sơ đồ chưa lưu được ghi rõ là gợi ý.
2. Chọn **Tự bố trí**. Kéo thả bàn/phòng đến vị trí thực tế; có thể dùng phím mũi tên để dịch 20 đơn vị hoặc Shift + mũi tên để dịch 1 đơn vị.
3. Chọn đối tượng để đổi kích thước, hình dáng, xoay 90°. Thêm tường/vách, cửa ra vào, quầy phục vụ, cầu thang, nhà vệ sinh và nhãn làm mốc nhận diện.
4. **Gỡ vị trí** chỉ đưa bàn/phòng về danh sách **Chưa bố trí**, không xóa tài nguyên hoặc thay đổi phiên/đơn. Chọn tài nguyên trong danh sách này để đặt lại vào vị trí trống.
5. Dùng **Hoàn tác / Ctrl + Z** khi cần. Sơ đồ có bàn/phòng chồng nhau được đánh dấu viền đỏ và chưa được lưu. Đối tượng bị giới hạn trong mặt bằng.
6. Chọn **Lưu sơ đồ** để áp dụng; **Hủy** để giữ bố trí đã lưu. Chuyển tầng, menu nội bộ hoặc chi nhánh khi có thay đổi sẽ yêu cầu xác nhận bỏ bản nháp. Đóng/tải lại trang dùng cảnh báo native của trình duyệt. Nút Back/Forward của trình duyệt chưa có route blocker chuyên biệt.

Khi phục vụ, vị trí được khóa: bấm bàn/phòng trên sơ đồ để nhận bàn, mở phiên hoặc xem đơn liên kết. Trạng thái và đồng hồ dùng chung dữ liệu với dạng thẻ. Tìm một tên hoặc lọc kết quả chỉ thuộc một tầng sẽ mở đúng tầng; những tài nguyên không khớp được làm mờ mà không đổi vị trí. Zoom và **Vừa khung** giúp xem mặt bằng rộng; màn hình nhỏ cuộn trong khung sơ đồ.

Khu vực lấy từ `Resource.zone` và sơ đồ đã lưu. Thêm bàn/phòng với tên khu vực mới sẽ tạo lựa chọn khu vực mới. Tài nguyên thêm sau khi lưu sơ đồ xuất hiện ở danh sách chưa bố trí. Mặt bằng dùng tọa độ minh họa 1000 × 640, không quy đổi sang mét hoặc dùng để đo đạc.

Trong demo, sơ đồ lưu trong `floorPlans` của cùng dữ liệu `mimp.workspace.demo.v1`. Dữ liệu demo cũ không cần xóa để dùng tính năng mới. Đây chưa phải phân quyền editor: khi nối backend, Owner/Manager được chỉnh sửa, nhân viên chỉ đọc và phục vụ theo quyền. Thiết kế tích hợp nằm tại [Resource floor plans](architecture/12-resource-floor-plans.md).

### Phục vụ tại bàn

1. Vào **Bàn & phòng**, chọn một bàn trống, nhập tên khách nếu cần.
2. Chọn **Nhận bàn & tạo đơn**. Bàn chuyển sang đang phục vụ và mở POS.
3. Chọn món, tăng/giảm số lượng; số lượng về 0 sẽ xóa món khỏi đơn.
4. Chốt đơn, kiểm tra tổng tiền rồi xác nhận thanh toán mẫu.
5. Đơn hoàn tất, bàn được giải phóng; tổng quan và báo cáo cập nhật từ cùng dữ liệu.

### Bi-a / karaoke

1. Chọn bàn bi-a hoặc phòng karaoke sẵn sàng và bắt đầu phiên.
2. Một phiên và một đơn liên kết được tạo; có thể thêm món trong suốt phiên.
3. Chốt phiên để dừng đồng hồ và ghi cước giờ vào đơn chờ thanh toán.
4. Thanh toán mô phỏng bằng tiền mặt, thẻ hoặc chuyển khoản. Với tiền mặt, nhập tiền khách đưa để xem tiền thừa.

Giá, block và thời lượng tối thiểu được chụp tại thời điểm mở phiên. Thuế được chụp theo đơn. Đổi cấu hình không thay đổi snapshot của giao dịch đã tạo. Cước minh họa dùng làm tròn lên: `ceil(max(số phút, phút tối thiểu) / block) × block × giá giờ / 60`, làm tròn đến đồng.

Tài nguyên được giữ đến khi đơn thanh toán thành công hoặc hủy. Đặt trước hiện chỉ chuyển trạng thái giữ bàn, chưa quản lý lịch đặt, thông tin khách hay xung đột khung giờ. Cấu hình ngành là metadata và phần xem trước, chưa kích hoạt/vô hiệu hóa module hay quản lý phiên bản cấu hình runtime.

### Báo cáo

Doanh thu lấy từ đơn `COMPLETED` theo `paidAt`, gồm tiền món, tiền giờ và thuế. Top sản phẩm chỉ cộng tiền món. Hiệu suất chỉ áp dụng tài nguyên tính giờ theo danh sách tài nguyên hiện tại, với mẫu số là thời gian từ đầu kỳ đến hiện tại theo 24h/ngày; chưa loại giờ đóng cửa hoặc thời gian trước khi tài nguyên được thêm. Phiên hủy không được tính, các khoảng trùng được hợp nhất.

Kỳ trước có cùng số ngày. Bộ dữ liệu ban đầu có 30 ngày nên kỳ so sánh trước đó có thể chưa đủ dữ liệu. CSV có BOM UTF-8 cho Excel và bảo vệ ô văn bản khỏi bị hiểu thành công thức.

## Dữ liệu và giới hạn

- Bộ mẫu có doanh nghiệp **Mộc & Co.**, 3 chi nhánh minh họa, 18 tài nguyên mỗi chi nhánh, 12 sản phẩm, 5 hồ sơ nhân sự và lịch sử 30 ngày. Tất cả tên, địa chỉ, giá và số liệu chỉ phục vụ thiết kế.
- Trạng thái demo lưu tại `mimp.workspace.demo.v1`; chi nhánh lưu tại `mimp.workspace.branch` trong `localStorage` của origin hiện tại. `localhost` và `127.0.0.1`, hoặc hai cổng khác nhau, có vùng lưu trữ riêng.
- Tải lại trang giữ dữ liệu khi trình duyệt cho phép lưu. Khi không thể lưu, giao diện hiện thông báo. Chưa đồng bộ giữa các tab, thiết bị hay tài khoản.
- **Cấu hình → Đặt lại dữ liệu mẫu** yêu cầu nhập `ĐẶT LẠI`, xóa thay đổi demo và sinh lại bộ mẫu theo thời điểm hiện tại. Chỉnh mã seed không tự ghi đè dữ liệu đã lưu.
- Vai trò nhân sự là hồ sơ minh họa; chưa có xác thực, gửi email, mời tài khoản hoặc thực thi RBAC. Không lưu thông tin đăng nhập thật trong demo.
- Thanh toán không thu tiền và không gọi cổng thanh toán. Phiếu tải xuống là phiếu mẫu, chưa phải hóa đơn điện tử hoặc nghiệp vụ kế toán.

## Quy ước thiết kế

Hướng **Accent ladder**, seed `1171748953`, giữ hệ chữ Segoe UI phù hợp Windows và màu xanh ngọc đã chọn. Màu đậm tập trung ở hành động và số liệu; trạng thái dùng màu nhạt kèm chữ, không chỉ dựa vào màu. Dấu hiệu riêng của MIMP là sơ đồ tài nguyên kết hợp bàn F&B, bi-a và phòng karaoke trong cùng không gian làm việc.

| Token | Giá trị |
| --- | --- |
| Nền / bề mặt | `#f5f7f6` / `#ffffff` |
| Chữ chính / phụ | `#243b34` / `#65746d` |
| Màu chủ đạo | `#13795b` |
| Viền panel / control | `#e4eae6` / `#ccd8d0` |
| Bán kính panel / control | 12px / 8px; các thẻ và ô nhỏ dùng 6–10px |
| Thanh điều hướng | 238px desktop, thu gọn dưới 1050px |
| Khoảng cách | Bội số 4px; khoảng chính 20px, lề desktop 28px |
| Font | Segoe UI, system sans; chữ số tabular tại bảng/KPI |

Dialog dùng phần tử `<dialog>` native, có focus trap và Escape. Nút có nhãn truy cập, form có label, lỗi validation và trạng thái rỗng. Giao diện tôn trọng `prefers-reduced-motion`. Component hiện tại được sở hữu trong repo, tương thích cấu trúc shadcn đã cấu hình; chưa cài Radix hoặc toàn bộ bộ component shadcn.

## Cấu trúc để tiếp tục phát triển

```text
frontend/src/
  app/App.tsx                   Router và providers
  app/WorkspaceLayout.tsx       Sidebar, scope, tìm kiếm, nhật ký
  modules/*                    Màn hình theo nghiệp vụ
  shared/components/ui.tsx      Button, Badge, Modal, form/search/stat helpers
  shared/store/model.ts         Types và helpers định dạng/tổng tiền demo
  shared/store/seed.ts          Dữ liệu mẫu xác định theo thời điểm khởi tạo
  shared/store/navigationGuard.tsx  Bảo vệ bản nháp khi điều hướng nội bộ
  shared/lib/floorPlan.ts       Gợi ý bố trí, kiểm tra tọa độ và chồng lấn
  shared/store/workspace.tsx    Context, thao tác và lưu demo
  shared/api/apiClient.ts      Axios client chuẩn bị cho Spring Boot
  index.css                    Tokens, layout và responsive
```

## Tích hợp backend từng bước

1. Hoàn thiện OpenAPI và DTO thống nhất theo `docs/architecture/06-api-contracts.md`.
2. Tách adapter demo và API. Thay dữ liệu Context ở từng module bằng query/mutation TanStack Query qua `apiClient`, bao gồm trạng thái loading/error/empty và invalidate query sau mutation.
3. Tích hợp đăng nhập, session/token lifecycle và xử lý 401. Không lấy hồ sơ nhân viên demo làm danh tính thật. `apiClient` hiện chỉ xóa `access_token` khi 401, chưa tự chuyển trang.
4. Backend kiểm tra tenant, chi nhánh và RBAC ở mọi request. Không coi select chi nhánh hoặc guard của React là ranh giới bảo mật. Khi tích hợp, ánh xạ ID chi nhánh API thật và cơ chế `X-Branch-Id`; khóa demo không tự thay ID cho API.
5. Backend sở hữu đồng hồ phiên, snapshot, BigDecimal, thuế, FSM, khóa tương tranh và tổng thanh toán. UI hiển thị số tiền có thẩm quyền từ API; không gửi tổng frontend như bằng chứng số tiền.
6. Thanh toán dùng Idempotency-Key ổn định cho một lần thử và đối soát phản hồi trước khi mở khóa bàn. Trạng thái guard trong demo chỉ minh họa tương tác.
7. Thay phép tổng hợp báo cáo cục bộ bằng analytics API/Data Mart, hiển thị thời điểm ETL cập nhật, độ đầy đủ kỳ dữ liệu và kết quả đối soát.
8. Triển khai audit, optimistic concurrency, cấu hình phiên bản/activate/rollback và state matrix trong backend trước khi đưa các thao tác quản trị vào vận hành.

Ưu tiên hoàn thiện một lát cắt từ UI đến DB (đăng nhập → mở bàn → món → thanh toán) trước, sau đó mở rộng dần các module.
