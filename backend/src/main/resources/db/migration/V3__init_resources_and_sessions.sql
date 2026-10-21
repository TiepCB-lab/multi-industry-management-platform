-- V3__init_resources_and_sessions.sql
-- Khởi tạo bảng Operational Resources và Sessions kèm Partial Unique Index chống Race Condition

CREATE TABLE IF NOT EXISTS operational_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    capacity INT NOT NULL DEFAULT 4,
    status VARCHAR(30) NOT NULL DEFAULT 'AVAILABLE',
    pricing_policy_id UUID REFERENCES pricing_policies(id),
    current_session_id UUID,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_resource_branch_code UNIQUE (branch_id, code)
);
CREATE INDEX IF NOT EXISTS idx_resources_tenant_branch ON operational_resources (tenant_id, branch_id);

CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    resource_id UUID NOT NULL REFERENCES operational_resources(id) ON DELETE RESTRICT,
    order_id UUID,
    pricing_policy_id UUID NOT NULL REFERENCES pricing_policies(id),
    pricing_snapshot JSONB NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    duration_minutes INT DEFAULT 0,
    time_charge NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RÀNG BUỘC VÀNG CHỐNG RACE CONDITION:
-- Đảm bảo 1 tài nguyên chỉ có duy nhất 1 phiên ACTIVE tại một thời điểm
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_resource_session 
ON sessions (resource_id) 
WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_sessions_tenant_branch ON sessions (tenant_id, branch_id);
