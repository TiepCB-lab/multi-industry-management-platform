# Báo cáo và phân tích

`LiveReportsPage` hiển thị báo cáo từ backend theo chi nhánh được cấp quyền và khoảng ngày đã chọn. API analytics đọc Data Mart được cập nhật theo batch ETL; dữ liệu không phải realtime và giao diện hiển thị thông tin lần cập nhật khi có thể.

Các mục gồm doanh thu, chốt sổ theo phương thức thanh toán, sản phẩm, bàn/phòng và so sánh chi nhánh. Bộ lọc gồm Hôm nay, 7 ngày, 30 ngày, tháng này và khoảng ngày tùy chỉnh. Mỗi mục có biểu đồ hoặc bảng chi tiết cùng trạng thái tải, trống và lỗi tương ứng. Khi tổng tiền món và tiền giờ khác tổng doanh thu, giao diện cảnh báo để đối soát.

`reportsApi.ts` kết nối các API `/api/v1/analytics/*`; dữ liệu được phân biệt theo tenant, chi nhánh và khoảng ngày, trong khi quyền được thực thi tại backend. Xem [kiến trúc dữ liệu](../../../../docs/architecture/09-data-engineering-and-reporting.md) và [kết quả kiểm thử](../../../../docs/architecture/10-testing-and-acceptance-strategy.md).
