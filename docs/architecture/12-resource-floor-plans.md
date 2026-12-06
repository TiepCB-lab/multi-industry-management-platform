# 12. Sơ đồ mặt bằng bàn/phòng

## Mục tiêu và trạng thái

Giúp nhân viên nhận diện vị trí bàn/phòng theo mặt bằng thực tế: lối vào, quầy, tường/vách, cầu thang và khu vực. Một chi nhánh có nhiều tầng/khu vực; mỗi khu vực có một bố trí đang sử dụng.

**Hiện trạng 06/12/2026:** F17 đã được người dùng nghiệm thu. Editor và viewer của màn hình quản lý bàn/phòng dùng dữ liệu backend; khu vực và bố trí được lưu tại PostgreSQL qua migration V19. Những thay đổi F17 hiện có trong working tree; trạng thái trên các nhánh Git khác cần kiểm tra riêng. Các kiểm tra kỹ thuật chưa hoàn tất không được suy ra từ việc nghiệm thu.

## Ranh giới nghiệp vụ

- `Resource` vẫn là bàn/phòng nghiệp vụ, được nhận diện bằng ID ổn định.
- `FloorPlan` chỉ quản lý cách hiển thị. Di chuyển, đổi hình hoặc gỡ vị trí không đổi tên, giá, trạng thái, phiên, đơn hoặc thanh toán của Resource.
- Resource chưa có vị trí vẫn tồn tại và có thể phục vụ qua dạng thẻ. Không tạo tài nguyên mới bằng cách nhân bản ô bản đồ.
- Các mốc là dữ liệu trình bày từ tập loại cho phép: `WALL`, `ENTRANCE`, `COUNTER`, `STAIRS`, `RESTROOM`, `LABEL`. Không thực thi script, HTML hoặc plugin từ cấu hình.
- Sơ đồ dùng chung giữa các mô hình F&B, bi-a, karaoke; những loại Resource được phép sử dụng vẫn do cấu hình ngành và backend quyết định.

## Mô hình FE hiện tại

```text
FloorPlan
  id, branchId, zone, width, height, updatedAt
  items: FloorPlanItem[]

FloorPlanItem
  id, kind, resourceId? (chỉ cho RESOURCE), label
  x, y, width, height
  rotation: 0 | 90 | 180 | 270
  shape: RECT | ROUND
```

Mặt bằng trống khởi tạo có kích thước 1000 × 640 đơn vị minh họa. Kéo thả bám lưới 20; bàn phím hỗ trợ dịch 1 đơn vị. Xoay đổi chiều rộng/cao, giữ tên đọc thẳng; các biểu tượng hướng như cửa thể hiện góc xoay. Không có phép đo chiều dài thực tế.

Luồng vận hành chính đọc và ghi sơ đồ qua API; workspace demo cũ không là nguồn dữ liệu cho màn hình này. Khu vực dùng `zoneId` ổn định, vì vậy đổi tên không thay đổi liên kết. Mỗi khu vực có tối đa một sơ đồ; bàn/phòng chưa gán khu vực vẫn tồn tại với `zone_id = NULL`.

## Các quy tắc kiểm tra

1. Resource phải thuộc đúng tenant, chi nhánh và khu vực của sơ đồ.
2. Một Resource xuất hiện nhiều nhất một lần trong một sơ đồ. ID đối tượng không trùng.
3. Tọa độ và kích thước phải là số hữu hạn; đối tượng nằm trong mặt bằng. FE hiện giới hạn mỗi chiều mặt bằng 200–3000, tối đa 150 đối tượng.
4. Resource cần rộng ít nhất 80 và cao ít nhất 70 để đọc tên; các mốc tối thiểu 10. Ô tròn có chiều rộng bằng chiều cao.
5. Các hộp Resource không chồng nhau; tiếp xúc biên được chấp nhận. Tường và mốc có thể chạm/chồng theo nhu cầu trình bày. Đây không phải kiểm tra kiến trúc xây dựng hoặc lối thoát hiểm.
6. Nhãn dài tối đa 60 ký tự và luôn được render như văn bản. Resource hiển thị tên/trạng thái từ dữ liệu nghiệp vụ, không lấy bản sao trạng thái lưu trong sơ đồ.
7. Editor chỉ thay đổi bản nháp; viewer chỉ mở thao tác tài nguyên. Thay đổi bố trí không phát sinh command mở/đóng phiên.

## Lưu trữ và API đã triển khai

Đặt capability trong module `resource` hiện có. Không cần microservice hoặc workflow engine riêng.

- `resource_zones`: tenant, branch, ID, tên, thứ tự và version. `operational_resources.zone_id` nullable, FK ghép bảo đảm đúng tenant/branch.
- `resource_floor_plans`: tenant, branch, zone, kích thước, `schema_version`, `version`, `items` JSONB và thông tin cập nhật. Backend kiểm tra resource trong cùng transaction.
- Ràng buộc duy nhất một bố trí đang dùng trên `(tenant_id, branch_id, zone_id)`.
- Placement nằm trong JSONB; không dùng JSONB làm bằng chứng tài nguyên thuộc tenant/branch.

Endpoint hiện hành (xem controller để đối chiếu chi tiết):

| API | Trách nhiệm |
| --- | --- |
| `GET /api/v1/branches/{branchId}/floor-plans/{zoneId}` | Đọc bố trí và version, hoặc trả trạng thái chưa có sơ đồ |
| `PUT /api/v1/branches/{branchId}/floor-plans/{zoneId}` | Ghi toàn bộ bản nháp hợp lệ với version đã đọc |
| `DELETE /api/v1/branches/{branchId}/floor-plans/{zoneId}` | Xóa bố trí theo version, giữ tài nguyên nghiệp vụ |
| `GET/POST /api/v1/branches/{branchId}/zones` | Đọc danh sách / tạo khu vực |
| `PATCH/DELETE /api/v1/branches/{branchId}/zones/{zoneId}` | Đổi tên / xóa khu vực trống |
| `PUT /api/v1/branches/{branchId}/zones/order` | Sắp xếp khu vực theo revision |
| `PUT /api/v1/resources/{resourceId}/zone` | Gán hoặc bỏ khu vực theo version tài nguyên |
| `GET /api/v1/branches/{branchId}/resource-operational-view` | Trạng thái từ resource, order, session và thời gian server |

Thời điểm lưu và người sửa do server gán. Optimistic locking dùng version; version cũ trả `409`, không âm thầm ghi đè. Payload bố trí sai hoặc Resource sai khu vực bị từ chối; thông báo backend hiện dùng lỗi chung cho bố trí không hợp lệ.

## Phân quyền và vận hành

- Owner/Branch Manager có quyền chỉnh bố trí trong phạm vi được cấp; Staff/Cashier xem và thao tác phục vụ theo quyền nghiệp vụ riêng.
- Server xác minh tenant/branch ở cả GET và PUT; FE ẩn nút chỉnh sửa chỉ là UX.
- Cache và query key bao gồm tenant, branch, zone. Sau lưu, lấy bản hợp lệ cùng version mới từ server.
- Trạng thái Resource và đồng hồ phiên lấy từ API vận hành, tách khỏi payload sơ đồ. Mất kết nối không được biến trạng thái cache thành trạng thái có thẩm quyền.
- Thêm Resource mới đưa vào danh sách chưa bố trí. Xóa/chuyển khu vực Resource cần cập nhật hoặc loại placement cũ trong cùng transaction; không làm lỗi toàn bộ viewer.
- Editor cần lưu hoặc hủy trước khi chuyển khu vực. FE bảo vệ chuyển menu nội bộ, chọn chi nhánh, Back/Forward và reload/đóng trang khi có bản nháp chưa lưu.
- `PENDING_PAYMENT` là trạng thái hiển thị suy ra từ Order; không thêm trạng thái này vào enum Resource. Bi-a/karaoke mở phiên với bảng giá được chọn khi bắt đầu. Chuyển khách/bàn/phòng là phạm vi F18, chưa triển khai trong F17.

## Tiêu chí kiểm tra

- Cùng tên khu vực nhưng khác chi nhánh có sơ đồ độc lập.
- Lưu và tải lại giữ nguyên vị trí; hủy bản nháp giữ bố trí cũ.
- Kéo, di chuyển bàn phím, xoay và đổi kích thước không vượt biên; Resource trùng/chồng/sai chi nhánh bị từ chối.
- Gỡ placement không xóa Resource hoặc đóng phiên; Resource mới không được tự chèn chồng vào bố trí đã lưu.
- Bấm tài nguyên trên viewer mở đúng luồng đang có; thay đổi trạng thái phản ánh trên cả sơ đồ và dạng thẻ.
- Hai quản lý sửa cùng version chỉ một người ghi thành công; tài khoản ngoài tenant không đọc/ghi được bố trí.
