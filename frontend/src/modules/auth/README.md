# Authentication UI

Trang đăng nhập dùng API JWT; route workspace yêu cầu phiên đăng nhập. Lựa chọn chi nhánh API chỉ gồm các UUID trong phản hồi đăng nhập, còn lựa chọn chi nhánh dữ liệu mẫu là riêng biệt.

Phiên frontend lưu trong localStorage và dùng thời hạn do API trả về. Khi tải lại trang, frontend gọi `/auth/me` trước khi hiển thị route bảo vệ; backend kiểm tra JWT, thu hồi và trạng thái/quyền hiện tại của user trên mỗi request. Khi API bảo vệ trả 401, phiên tương ứng bị xóa. Đăng xuất gọi API thu hồi token hiện tại trước khi xóa phiên và cache; nếu không liên lạc được backend, giao diện báo lỗi để thử lại. Các luồng nghiệp vụ khác có trạng thái tích hợp riêng.
