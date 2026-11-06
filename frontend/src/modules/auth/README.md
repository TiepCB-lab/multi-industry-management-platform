# Authentication UI

Trang đăng nhập dùng API JWT; route workspace yêu cầu phiên đăng nhập. Lựa chọn chi nhánh API chỉ gồm các UUID trong phản hồi đăng nhập, còn lựa chọn chi nhánh dữ liệu mẫu là riêng biệt.

Phiên frontend được lưu trong localStorage và dựa vào thời hạn do API trả về; backend vẫn xác thực token và phân quyền trên mỗi request. Khi API bảo vệ trả 401, phiên hiện tại bị xóa. Frontend chưa xác minh lại user qua `/auth/me` khi tải lại trang. Dữ liệu vận hành còn là demo, chưa kết nối backend.
