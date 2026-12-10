# 09. Kỹ Thuật Dữ Liệu & Báo Cáo Phân Tích (Data Engineering & Reporting)

> Cập nhật 10/12/2026: ETL chạy theo lịch trong Compose, có advisory lock và cửa sổ replay. Batch PostgreSQL test độc lập đã kiểm tra đối soát mẫu, replay, phiên qua ngày và khóa chống chạy chồng; giao dịch có timestamp cũ hơn cửa sổ replay có thể cần chạy bù. Sai lệch giữa thành phần và thanh toán có thể do làm tròn, thuế hoặc giảm giá. Xem [bằng chứng và giới hạn](10-testing-and-acceptance-strategy.md).

---

## 1. Vai Trò & Phạm Vi Phân Hệ Kỹ Thuật Dữ Liệu (Data Engineering Context)

Trong dự án hai thành viên, Thành viên thứ hai (Data Engineering & Operations/Analytics Lead) đảm trách độc lập Phân hệ Kỹ thuật Dữ liệu kết hợp triển khai giao diện phân tích báo cáo và các màn hình vận hành giao dịch (POS / Phiên vận hành / Đơn hàng), tập trung vào việc:
1. Xây dựng đường ống dẫn dữ liệu **Python Batch ETL Pipeline** tự động, có khả năng phục hồi lỗi và đảm bảo tính lũy thừa (Idempotency).
2. Thiết kế và vận hành kho dữ liệu phân tích **Data Mart** theo mô hình hình sao (**Star Schema**) tại schema `analytics`.
3. Cung cấp các chỉ số kinh doanh chính xác (KPIs: Doanh thu, tỷ lệ khai thác tài nguyên, top mặt hàng bán chạy) cho ban giám đốc và chủ doanh nghiệp mà không làm ảnh hưởng đến hiệu năng của hệ thống giao dịch trực tuyến (OLTP).
4. Xây dựng màn hình báo cáo phân tích (`LiveReportsPage`) và màn hình vận hành (`SessionsPage`, `OrdersPage`).

```mermaid
graph LR
    subgraph OLTP ["Operational Database (Schema: public)"]
        Orders["orders"]
        OrderItems["order_items"]
        Sessions["sessions"]
        Payments["payment_records"]
        Resources["operational_resources"]
    end

    subgraph ETLPipeline ["Python ETL Engine (Batch Runner)"]
        Extractor["Extract Module\n(Incremental by updated_at)"]
        Transformer["Transform Module\n(Business Logic & Aggregation)"]
        Validator["Quality Check Module\n(Data Quality Rules)"]
        Loader["Load Module\n(Idempotent Upsert)"]
        
        Extractor --> Transformer --> Validator --> Loader
    end

    subgraph OLAP ["Data Mart (Schema: analytics)"]
        DimDate["dim_date"]
        DimBranch["dim_branch"]
        DimResource["dim_resource"]
        DimItem["dim_catalog_item"]
        FactRevenue["fact_daily_revenue"]
        FactUtilization["fact_resource_utilization"]
        FactItemSales["fact_product_sales_daily"]
    end

    OLTP -->|Read Only| Extractor
    Loader -->|Write UPSERT| OLAP
```

---

## 2. Mô Hình Dữ Liệu Phân Tích (Star Schema Data Mart)

### 2.1. Các Bảng Chiều (Dimension Tables)
* **`dim_date`**: Khóa ngày (`date_key INT YYYYMMDD`), `full_date`, `day_of_week`, `day_name`, `month`, `quarter`, `year`, `is_weekend`.
* **`dim_tenant`**: `tenant_key`, `tenant_id`, `tenant_name`, `industry_type`.
* **`dim_branch`**: `branch_key`, `branch_id`, `tenant_id`, `branch_name`, `city`.
* **`dim_resource`**: `resource_key`, `resource_id`, `resource_name`, `resource_type`, `capacity`.
* **`dim_catalog_item`**: `item_key`, `catalog_item_id`, `item_name`, `category`, `unit`.

### 2.2. Các Bảng Sự Kiện (Fact Tables)

#### A. Bảng Sự Kiện Doanh Thu Hằng Ngày (`fact_daily_revenue`)
Mỗi bản ghi đại diện cho tổng hợp doanh thu của một chi nhánh trong một ngày:
```sql
CREATE TABLE analytics.fact_daily_revenue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date_key INT NOT NULL REFERENCES analytics.dim_date(date_key),
    tenant_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    total_revenue NUMERIC(15, 2) NOT NULL DEFAULT 0.00, -- Doanh thu tổng
    product_revenue NUMERIC(15, 2) NOT NULL DEFAULT 0.00, -- Doanh thu từ món ăn/nước uống
    time_service_revenue NUMERIC(15, 2) NOT NULL DEFAULT 0.00, -- Doanh thu cước giờ
    completed_orders_count INT NOT NULL DEFAULT 0,
    cancelled_orders_count INT NOT NULL DEFAULT 0,
    average_order_value NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_daily_revenue_branch_date UNIQUE (tenant_id, branch_id, date_key)
);
```

#### B. Bảng Sự Kiện Khai Thác Tài Nguyên (`fact_resource_utilization`)
Đo lường hiệu suất sử dụng bàn/phòng trong ngày:
```sql
CREATE TABLE analytics.fact_resource_utilization (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date_key INT NOT NULL REFERENCES analytics.dim_date(date_key),
    tenant_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    resource_id UUID NOT NULL,
    total_available_hours NUMERIC(6, 2) NOT NULL DEFAULT 16.00, -- Số giờ mở cửa chi nhánh
    total_occupied_hours NUMERIC(6, 2) NOT NULL DEFAULT 0.00, -- Tổng số giờ có khách
    occupancy_rate_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00, -- Tỷ lệ lấp đầy (%)
    session_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_resource_utilization_date UNIQUE (resource_id, date_key)
);
```

#### C. Bảng Sự Kiện Bán Hàng Theo Mặt Hàng (`fact_product_sales_daily`)
Theo dõi món nào bán chạy nhất để tối ưu hóa nhập hàng:
```sql
CREATE TABLE analytics.fact_product_sales_daily (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date_key INT NOT NULL REFERENCES analytics.dim_date(date_key),
    tenant_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    catalog_item_id UUID NOT NULL,
    quantity_sold INT NOT NULL DEFAULT 0,
    total_sales_amount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    CONSTRAINT uq_product_sales_item_date UNIQUE (branch_id, catalog_item_id, date_key)
);
```

---

## 3. Chiến Lược Xử Lý ETL Chi Tiết (Extract - Transform - Load)

Pipeline được cài đặt bằng **Python 3.11** sử dụng `SQLAlchemy` và `pandas` với quy trình 4 giai đoạn chuẩn mực:

### 3.1. Trích xuất Tăng dần (Incremental Extraction)
* Quản lý trạng thái mẻ qua bảng `analytics.etl_batch_log` (`batch_id`, `started_at`, `status`, `last_extracted_timestamp`).
* Trích xuất các bản ghi thay đổi từ schema `public` dựa trên điều kiện:
  ```sql
  WHERE updated_at >= :last_extracted_timestamp AND updated_at < :current_batch_cutoff
  ```

### 3.2. Biến đổi Dữ liệu & Quy tắc Nghiệp vụ (Transformation)
* Tổng doanh thu dùng `payment_records` có trạng thái `SUCCESS`, nhóm theo ngày thanh toán giờ Việt Nam; các chỉ số thành phần lấy theo đơn liên quan. Đơn hủy được đếm riêng.
* Tách bạch rõ ràng giữa:
  * Doanh thu sản phẩm: $\text{product\_revenue} = \sum \text{orders.subtotal}$ theo đơn duy nhất.
  * Doanh thu cước giờ: $\text{time\_service\_revenue} = \sum \text{orders.time\_charge}$.
  * Tổng doanh thu: $\text{total\_revenue} = \sum \text{payment\_records.amount\_paid}$. Tổng này có thể khác tổng hai thành phần do thuế, giảm giá hoặc làm tròn; giao diện hiển thị cảnh báo để đối soát.
* Tính tỷ lệ lấp đầy tài nguyên:
  $$\text{occupancy\_rate} = \frac{\sum \text{duration\_minutes}}{60 \times \text{operating\_hours}} \times 100\%$$

### 3.3. Kiểm Tra Chất Lượng Dữ Liệu (Data Quality Gate)
Trước khi nạp vào Fact table, Python script chạy bộ kiểm tra chất lượng tự động:
1. **Kiểm tra âm:** Báo động và từ chối nếu phát hiện `total_revenue < 0` hoặc `quantity_sold < 0`.
2. **Kiểm tra ngày và định danh:** Validate `date_key`, khóa tenant/chi nhánh/tài nguyên và tham chiếu dimension. Không áp đặt tổng thanh toán bằng tổng hai thành phần.
3. **Kiểm tra khóa ngoại:** Đảm bảo toàn bộ `branch_id`, `resource_id` đều tồn tại trong Dimension tương ứng.

### 3.4. Nạp Dữ Liệu Lũy Thừa (Idempotent Load)
Để đảm bảo việc chạy lại mẻ (Retry) không làm nhân đôi số liệu:
* Sử dụng câu lệnh PostgreSQL `INSERT ... ON CONFLICT (tenant_id, branch_id, date_key) DO UPDATE SET ...`
* Nhờ đó, nếu một mẻ bị ngắt quãng giữa chừng hoặc chạy lại cho cùng 1 ngày, dữ liệu trong bảng Fact sẽ được cập nhật lại chính xác mà không sinh thêm dòng rác.

---

## 4. Kịch Bản Đối Chiếu Dữ Liệu Nguồn & Đích (Reconciliation Scenario)

Quy trình nghiệm thu bắt buộc đối với phân hệ Data Engineering:
1. **Bước 1:** Chạy câu lệnh SQL đối soát trực tiếp trên OLTP:
   ```sql
   SELECT SUM(amount_paid) FROM public.payment_records 
   WHERE payment_status = 'SUCCESS' 
     AND recorded_at >= '2026-10-15 00:00:00+07' 
     AND recorded_at < '2026-10-16 00:00:00+07';
   ```
2. **Bước 2:** Chạy câu lệnh SQL truy vấn trên Fact table của Data Mart:
   ```sql
   SELECT SUM(total_revenue) FROM analytics.fact_daily_revenue 
   WHERE date_key = 20261015;
   ```
3. **Bước 3:** So sánh hai kết quả. Nếu độ chênh lệch bằng **0.00 VNĐ**, mẻ ETL được chứng nhận đạt yêu cầu chất lượng (Reconciliation PASS).
