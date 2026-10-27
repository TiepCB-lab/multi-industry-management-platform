-- V7__init_analytics_schema.sql
-- Khởi tạo Schema Analytics, các bảng chiều (Dimension) và bảng sự kiện (Fact) cho Data Mart

CREATE SCHEMA IF NOT EXISTS analytics;

-- 1. BẢNG CHIỀU (DIMENSION TABLES)

-- Bảng chiều ngày tháng
CREATE TABLE IF NOT EXISTS analytics.dim_date (
    date_key INT PRIMARY KEY, -- Định dạng YYYYMMDD
    full_date DATE NOT NULL,
    day_of_week INT NOT NULL,
    day_name VARCHAR(20) NOT NULL,
    month INT NOT NULL,
    quarter INT NOT NULL,
    year INT NOT NULL,
    is_weekend BOOLEAN NOT NULL DEFAULT FALSE
);

-- Bảng chiều doanh nghiệp
CREATE TABLE IF NOT EXISTS analytics.dim_tenant (
    tenant_key INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id UUID NOT NULL,
    tenant_name VARCHAR(255) NOT NULL,
    industry_type VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_dim_tenant_id UNIQUE (tenant_id)
);

-- Bảng chiều chi nhánh
CREATE TABLE IF NOT EXISTS analytics.dim_branch (
    branch_key INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    branch_name VARCHAR(255) NOT NULL,
    city VARCHAR(100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_dim_branch_id UNIQUE (branch_id)
);

-- Bảng chiều tài nguyên vận hành (bàn, phòng, sân)
CREATE TABLE IF NOT EXISTS analytics.dim_resource (
    resource_key INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    resource_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    resource_name VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    capacity INT NOT NULL DEFAULT 4,
    CONSTRAINT uq_dim_resource_id UNIQUE (resource_id)
);

-- Bảng chiều mặt hàng danh mục F&B / dịch vụ
CREATE TABLE IF NOT EXISTS analytics.dim_catalog_item (
    item_key INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    catalog_item_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    item_code VARCHAR(50) NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    unit VARCHAR(30),
    CONSTRAINT uq_dim_catalog_item_id UNIQUE (catalog_item_id)
);

-- 2. BẢNG SỰ KIỆN (FACT TABLES)

-- Bảng sự kiện Doanh thu hàng ngày theo chi nhánh
CREATE TABLE IF NOT EXISTS analytics.fact_daily_revenue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date_key INT NOT NULL REFERENCES analytics.dim_date(date_key),
    tenant_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    total_revenue NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    product_revenue NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    time_service_revenue NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    completed_orders_count INT NOT NULL DEFAULT 0,
    cancelled_orders_count INT NOT NULL DEFAULT 0,
    average_order_value NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_daily_revenue_branch_date UNIQUE (tenant_id, branch_id, date_key)
);
CREATE INDEX IF NOT EXISTS idx_fact_revenue_tenant_date ON analytics.fact_daily_revenue (tenant_id, date_key);

-- Bảng sự kiện Hiệu suất khai thác tài nguyên (bàn/phòng) theo ngày
CREATE TABLE IF NOT EXISTS analytics.fact_resource_utilization (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date_key INT NOT NULL REFERENCES analytics.dim_date(date_key),
    tenant_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    resource_id UUID NOT NULL,
    total_available_hours NUMERIC(6, 2) NOT NULL DEFAULT 16.00,
    total_occupied_hours NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    occupancy_rate_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    session_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_resource_utilization_date UNIQUE (resource_id, date_key)
);
CREATE INDEX IF NOT EXISTS idx_fact_utilization_tenant_date ON analytics.fact_resource_utilization (tenant_id, date_key);

-- Bảng sự kiện Bán hàng theo từng mặt hàng theo ngày
CREATE TABLE IF NOT EXISTS analytics.fact_product_sales_daily (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    date_key INT NOT NULL REFERENCES analytics.dim_date(date_key),
    tenant_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    catalog_item_id UUID NOT NULL,
    quantity_sold INT NOT NULL DEFAULT 0,
    total_sales_amount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_product_sales_item_date UNIQUE (branch_id, catalog_item_id, date_key)
);
CREATE INDEX IF NOT EXISTS idx_fact_sales_tenant_date ON analytics.fact_product_sales_daily (tenant_id, date_key);

-- 3. BẢNG NHẬT KÝ MẺ ETL (ETL BATCH LOG)
CREATE TABLE IF NOT EXISTS analytics.etl_batch_log (
    batch_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ,
    status VARCHAR(30) NOT NULL DEFAULT 'RUNNING', -- RUNNING, SUCCESS, FAILED
    last_extracted_timestamp TIMESTAMPTZ,
    records_extracted INT DEFAULT 0,
    records_loaded INT DEFAULT 0,
    error_message TEXT
);
