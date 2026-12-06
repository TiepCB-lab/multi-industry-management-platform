# Configuration API: phiên và FSM

Các endpoint dùng JWT; tạo nháp, kích hoạt và rollback yêu cầu `ROLE_BUSINESS_OWNER`. Đọc cấu hình ACTIVE cho phép owner và branch manager. Tenant được lấy từ JWT.

**Kiểm tra ngành:** mỗi tenant thí điểm chỉ dùng loại tài nguyên thuộc ngành của mình: F&B → `TABLE_FNB`, bi-a → `TABLE_BILLIARDS`, karaoke → `ROOM_KARAOKE`. Backend kiểm tra khi tạo nháp, kích hoạt hoặc rollback cấu hình; đồng thời kiểm tra tạo/sửa bàn phòng và giao dịch mới có gắn bàn/phòng. Khi chưa có cấu hình ACTIVE, quy tắc ngành vẫn được áp dụng. Quy tắc này không kiểm tra lại phiên/đơn đã mở khi kết thúc hoặc thanh toán, để giữ snapshot và lịch sử.

`GET /api/v1/resources/allowed-type` trả `{"resourceType":"TABLE_FNB"}` (hoặc loại phù hợp ngành của tenant trong JWT) cho owner, quản lý, thu ngân và nhân viên. Màn hình cấu hình và bàn/phòng dùng API này để giới hạn lựa chọn. Bàn/phòng cũ khác ngành vẫn hiện kèm cảnh báo để xử lý phiên đang mở; API tiếp tục kiểm tra độc lập khi ghi.

Dữ liệu ngành cũ `FNB` được hiểu là nhà hàng. Mã cũ `ENTERTAINMENT` không phân biệt bi-a/karaoke: backend từ chối các thao tác mới cần xác định ngành và yêu cầu rà soát dữ liệu, không tự đổi ngành hoặc xóa dữ liệu. Xem [phạm vi](01-project-scope-and-requirements.md#13-làm-rõ-đa-ngành-quyết-định-ngày-15112026).

`POST /api/v1/configurations/drafts` nhận ví dụ:

```json
{
  "version": "v1.0",
  "schemaData": {
    "enabledModules": { "moduleSessions": true },
    "resourceTypes": [
      {
        "code": "TABLE_BILLIARDS",
        "supportsSession": true,
        "defaultPricingPolicyId": "00000000-0000-0000-0000-000000000001"
      }
    ],
    "fsmRules": [
      { "from": "ACTIVE", "event": "END_SESSION", "to": "COMPLETED" },
      { "from": "ACTIVE", "event": "CANCEL_SESSION", "to": "CANCELLED" }
    ]
  }
}
```

Thay UUID ví dụ bằng bảng giá `TIME_BASED` đang hoạt động, thuộc cùng tenant. `END_SESSION` bắt buộc khi bật phiên; `CANCEL_SESSION` là tùy chọn. `TABLE_BILLIARDS`, `ROOM_KARAOKE` hỗ trợ phiên; `TABLE_FNB` không hỗ trợ phiên. Mỗi rule chỉ gồm `from`, `event`, `to`. Nghiệp vụ thực thi guard và tác động phụ trong code, không nhận script hoặc action tùy ý.

Ngoài hai sự kiện phiên trong ví dụ, cấu hình có thể khai báo các sự kiện sau:

| Nhóm | Event | From → To |
| --- | --- | --- |
| Đơn | `MODIFY_ITEMS` | `OPEN` → `OPEN` |
| Đơn | `CHECKOUT_REQUEST` | `OPEN` → `PENDING_PAYMENT` |
| Đơn | `PAYMENT_SUCCESS` | `PENDING_PAYMENT` → `COMPLETED` |
| Đơn | `CANCEL_ORDER` | `OPEN` → `CANCELLED` |
| Bàn/phòng | `START_SESSION`, `ASSIGN_ORDER` | `AVAILABLE` → `OCCUPIED` |
| Bàn/phòng | `RELEASE_RESOURCE` | `OCCUPIED` → `AVAILABLE` |
| Bàn/phòng | `SET_MAINTENANCE` / `SET_AVAILABLE` | `AVAILABLE` → `MAINTENANCE` / `MAINTENANCE` → `AVAILABLE` |
| Bàn/phòng | `RESERVE_RESOURCE` / `CANCEL_RESERVATION` | `AVAILABLE` → `RESERVED` / `RESERVED` → `AVAILABLE` |

Khi khai báo nhóm đơn, phải có `MODIFY_ITEMS`, `CHECKOUT_REQUEST`, `PAYMENT_SUCCESS`; nếu cho hủy phiên thì cũng phải có `CANCEL_ORDER`. Khi khai báo nhóm bàn/phòng, phải có `START_SESSION`, `ASSIGN_ORDER`, `RELEASE_RESOURCE`, `SET_AVAILABLE`, `CANCEL_RESERVATION`; `SET_MAINTENANCE` và `RESERVE_RESOURCE` là tùy chọn. Các đường thoát bắt buộc giúp tránh cấu hình làm kẹt giao dịch hoặc bàn. Nếu cấu hình cũ không có rule nào của một nhóm đơn hoặc bàn/phòng, nhóm đó tiếp tục dùng hành vi cũ trong code.

`POST /api/v1/configurations/{id}/activate` kích hoạt bản DRAFT; `POST /api/v1/configurations/rollback/{version}` khôi phục bản ARCHIVED. `GET /api/v1/configurations/active` đọc bản ACTIVE. Không có API sửa nội dung bản đã tạo: tạo phiên bản mới để thay đổi.

Khi kích hoạt, client có thể gửi header `X-Expected-Configuration` bằng ID của bản ACTIVE đã đọc, hoặc `none` nếu chưa có bản ACTIVE. Server đối chiếu sau khi khóa tenant và trả `409 Conflict` nếu cấu hình đã thay đổi; client cần tải lại trước khi quyết định áp dụng. Bản DRAFT đã tạo vẫn còn khi kích hoạt thất bại. Header là tùy chọn để tương thích client cũ; nếu bỏ qua, server không phát hiện việc client ghi dựa trên dữ liệu cũ.

Khi có cấu hình ACTIVE, chỉ loại tài nguyên được bật mới mở được phiên; phiên và đơn liên kết dùng cùng snapshot quy tắc tại thời điểm mở. Đơn bán lẻ độc lập cũng lưu cấu hình khi tạo; thanh toán và trả bàn dùng snapshot của đơn. Đổi trạng thái bàn rảnh dùng cấu hình ACTIVE hiện tại. Với phiên bi-a/karaoke, người dùng chọn bảng giá hoạt động khi bắt đầu; máy chủ lưu snapshot giá riêng cho phiên. Với tenant chưa có cấu hình ACTIVE, hoặc giao dịch đã tồn tại trước migration, hệ thống tiếp tục dùng hành vi cũ. Những chuyển đổi chưa có luồng nghiệp vụ trong backend, như mở lại đơn, chưa được nhận trong allowlist.
