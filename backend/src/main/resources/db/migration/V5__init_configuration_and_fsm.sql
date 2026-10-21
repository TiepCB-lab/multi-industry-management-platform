-- V5__init_configuration_and_fsm.sql
-- Khởi tạo bảng Industry Templates và Tenant Configurations, cùng Schema analytics cho Data Mart

CREATE TABLE IF NOT EXISTS industry_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    template_data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tenant_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    version VARCHAR(20) NOT NULL,
    schema_data JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    activated_at TIMESTAMPTZ,
    activated_by VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tenant_config_version UNIQUE (tenant_id, version)
);

-- KHỞI TẠO SCHEMA ANALYTICS CHO DATA MART
CREATE SCHEMA IF NOT EXISTS analytics;

CREATE TABLE IF NOT EXISTS analytics.dim_date (
    date_key INT PRIMARY KEY,
    full_date DATE NOT NULL,
    day_of_week INT NOT NULL,
    day_name VARCHAR(20) NOT NULL,
    month INT NOT NULL,
    year INT NOT NULL,
    is_weekend BOOLEAN NOT NULL
);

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
    CONSTRAINT uq_daily_revenue_branch_date UNIQUE (tenant_id, branch_id, date_key)
);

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
    CONSTRAINT uq_resource_utilization_date UNIQUE (resource_id, date_key)
);
