# 12. Sơ đồ mặt bằng bàn/phòng

## Mục tiêu và trạng thái

Giúp nhân viên nhận diện vị trí bàn/phòng theo mặt bằng thực tế: lối vào, quầy, tường/vách, cầu thang và khu vực. Một chi nhánh có nhiều tầng/khu vực; mỗi khu vực có một bố trí đang sử dụng.

**Đã triển khai ở FE:** sơ đồ tương tác, editor kéo thả, viewer phục vụ, lưu demo tại trình duyệt, kiểm tra chồng lấn và tọa độ, bảo vệ bản nháp. **Phần BE bên dưới là thiết kế đề xuất, chưa có endpoint, migration hoặc phân quyền thực tế.**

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

Mặt bằng gợi ý là 1000 × 640 đơn vị minh họa. Kéo thả bám lưới 20; bàn phím hỗ trợ dịch 1 đơn vị. Xoay đổi chiều rộng/cao, giữ tên đọc thẳng; các biểu tượng hướng như cửa thể hiện góc xoay. Không có phép đo chiều dài thực tế.

Sơ đồ lưu trong trường `floorPlans?` của workspace demo, tương thích với dữ liệu trước đó chưa có trường này. Khu vực hiện dùng tên `Resource.zone`; khi nối BE nên dùng `zoneId` ổn định để đổi tên khu vực không làm mất liên kết.

## Các quy tắc kiểm tra

1. Resource phải thuộc đúng tenant, chi nhánh và khu vực của sơ đồ.
2. Một Resource xuất hiện nhiều nhất một lần trong một sơ đồ. ID đối tượng không trùng.
3. Tọa độ và kích thước phải là số hữu hạn; đối tượng nằm trong mặt bằng. FE hiện giới hạn mỗi chiều mặt bằng 200–3000, tối đa 150 đối tượng.
4. Resource cần rộng ít nhất 80 và cao ít nhất 70 để đọc tên; các mốc tối thiểu 10. Ô tròn có chiều rộng bằng chiều cao.
5. Các hộp Resource không chồng nhau; tiếp xúc biên được chấp nhận. Tường và mốc có thể chạm/chồng theo nhu cầu trình bày. Đây không phải kiểm tra kiến trúc xây dựng hoặc lối thoát hiểm.
6. Nhãn dài tối đa 60 ký tự và luôn được render như văn bản. Resource hiển thị tên/trạng thái từ dữ liệu nghiệp vụ, không lấy bản sao trạng thái lưu trong sơ đồ.
7. Editor chỉ thay đổi bản nháp; viewer chỉ mở thao tác tài nguyên. Thay đổi bố trí không phát sinh command mở/đóng phiên.

## Lưu trữ và API đề xuất cho BE

Đặt capability trong module `resource` hiện có. Không cần microservice hoặc workflow engine riêng.

- `resource_zones`: tenant, branch, tên khu vực và thứ tự hiển thị; ánh xạ Resource vào khu vực bằng FK khi chuẩn hóa zone.
- `resource_floor_plans`: tenant, branch, zone, kích thước, `schema_version`, `version`, dữ liệu bố trí và audit. Có thể dùng JSONB cho các mốc và thông số trình bày; liên kết Resource cần được kiểm tra bằng truy vấn nghiệp vụ trong cùng transaction.
- Ràng buộc duy nhất một bố trí đang dùng trên `(tenant_id, branch_id, zone_id)`.
- Nếu lưu các placement thành bảng riêng, dùng FK và unique cho liên kết Resource. Không nhận JSONB làm bằng chứng tài nguyên thuộc tenant/branch.

Endpoint dự kiến, cần chốt với OpenAPI trước khi tích hợp:

| API đề xuất | Trách nhiệm |
| --- | --- |
| `GET /api/v1/branches/{branchId}/floor-plans/{zoneId}` | Đọc bố trí và version, hoặc trả trạng thái chưa có sơ đồ |
| `PUT /api/v1/branches/{branchId}/floor-plans/{zoneId}` | Ghi toàn bộ bản nháp hợp lệ với version đã đọc |

Thời điểm lưu và người sửa do server gán. Dùng optimistic locking (`@Version` hoặc cơ chế tương đương); version cũ trả `409` cùng hướng dẫn tải bản mới, không âm thầm ghi đè bố trí của người khác. Lỗi tọa độ, chồng lấn hoặc Resource sai khu vực trả ProblemDetail với lỗi cụ thể.

## Phân quyền và vận hành

- Owner/Branch Manager có quyền chỉnh bố trí trong phạm vi được cấp; Staff/Cashier xem và thao tác phục vụ theo quyền nghiệp vụ riêng.
- Server xác minh tenant/branch ở cả GET và PUT; FE ẩn nút chỉnh sửa chỉ là UX.
- Cache và query key bao gồm tenant, branch, zone. Sau lưu, lấy bản hợp lệ cùng version mới từ server.
- Trạng thái Resource và đồng hồ phiên lấy từ API vận hành, tách khỏi payload sơ đồ. Mất kết nối không được biến trạng thái cache thành trạng thái có thẩm quyền.
- Thêm Resource mới đưa vào danh sách chưa bố trí. Xóa/chuyển khu vực Resource cần cập nhật hoặc loại placement cũ trong cùng transaction; không làm lỗi toàn bộ viewer.
- Editor cần lưu hoặc hủy trước khi chuyển khu vực. FE hiện bảo vệ chuyển menu nội bộ, kết quả tìm kiếm, chọn chi nhánh và reload/đóng trang; Back/Forward chưa có route blocker riêng.

## Tiêu chí kiểm tra

- Cùng tên khu vực nhưng khác chi nhánh có sơ đồ độc lập.
- Lưu và tải lại giữ nguyên vị trí; hủy bản nháp giữ bố trí cũ.
- Kéo, di chuyển bàn phím, xoay và đổi kích thước không vượt biên; Resource trùng/chồng/sai chi nhánh bị từ chối.
- Gỡ placement không xóa Resource hoặc đóng phiên; Resource mới không được tự chèn chồng vào bố trí đã lưu.
- Bấm tài nguyên trên viewer mở đúng luồng đang có; thay đổi trạng thái phản ánh trên cả sơ đồ và dạng thẻ.
- Hai quản lý sửa cùng version chỉ một người ghi thành công; tài khoản ngoài tenant không đọc/ghi được bố trí.
