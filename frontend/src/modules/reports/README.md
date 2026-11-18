# Reporting & Analytics UI (Data Mart)

Giao diện báo cáo phân tích phục vụ Ban Giám đốc và Quản lý chi nhánh theo dõi doanh thu và hiệu quả khai thác tài nguyên theo khoảng thời gian 7, 14, 30 ngày.

## 1. Kiến trúc & Nguồn Dữ liệu
- Toàn bộ số liệu trên màn hình `ReportsPage` được kết nối trực tiếp đến **Data Mart** qua Spring Boot REST API (`/api/v1/analytics/*`).
- Truy vấn độc lập trên schema `analytics` (Star Schema), đảm bảo chỉ đọc (**Read-Only**) và cách ly hoàn toàn với hiệu năng giao dịch trực tuyến (**OLTP**).
- Dữ liệu đồng bộ định kỳ qua đường ống **Python Batch ETL Pipeline** và kiểm duyệt qua Cổng chất lượng dữ liệu (**Data Quality Gate**).

## 2. API Endpoints Kết Nối (`reportsApi.ts`)
- `GET /api/v1/analytics/revenue/daily`: Doanh thu theo ngày, tách bạch món F&B và cước giờ bàn/phòng (`fact_daily_revenue`).
- `GET /api/v1/analytics/products/top`: Top sản phẩm/mặt hàng bán chạy nhất (`fact_product_sales_daily`).
- `GET /api/v1/analytics/resources/utilization`: Hiệu suất sử dụng bàn/phòng bi-a/karaoke (`fact_resource_utilization`).
- `GET /api/v1/analytics/batch/latest`: Thông tin mẻ ETL mới nhất (`etl_batch_log`) hiển thị thời điểm đồng bộ và số bản ghi.
- `GET /api/v1/analytics/branches/summary`: Tổng hợp và so sánh doanh thu giữa các chi nhánh trong tenant.

## 3. Tính Năng Giao Diện
- **Hiển thị mốc đồng bộ ETL:** Badge trạng thái mẻ ETL gần nhất (thời điểm hoàn tất, số bản ghi nạp).
- **Trạng thái giao diện đầy đủ:** Quản lý rõ ràng trạng thái Đang tải (Loading Skeleton), Lỗi kết nối (Error Alert with Retry), và Dữ liệu trống (Empty State).
- **Bộ lọc linh hoạt:** Chuyển đổi nhanh 7 ngày / 14 ngày / 30 ngày kèm so sánh chi nhánh chéo.
- **Biểu đồ trực quan:**
  - Biểu đồ đường SVG xu hướng doanh thu hằng ngày (có đường nét đứt so sánh chi nhánh).
  - Biểu đồ Donut cơ cấu doanh thu (F&B vs Cước giờ tính phòng/bàn).
  - Thanh tiến trình hiệu suất tài nguyên (occupancy rate) kèm số phiên.
- **Xuất báo cáo CSV:** Xuất số liệu chuẩn UTF-8 BOM từ Data Mart, mở trực tiếp trên Excel.
- **Bảo mật & Phân quyền:** RBAC chỉ cho phép `BUSINESS_OWNER` và `BRANCH_MANAGER`, tự động cách ly dữ liệu theo `TenantContextHolder` (từ chối 403/404 với người dùng ngoài phạm vi).
