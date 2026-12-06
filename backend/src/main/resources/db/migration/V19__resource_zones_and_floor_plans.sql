ALTER TABLE branches ADD COLUMN zone_revision BIGINT NOT NULL DEFAULT 0;

CREATE TABLE resource_zones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    name VARCHAR(100) NOT NULL CHECK (length(trim(name)) > 0),
    sort_order INTEGER NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_resource_zone_scope UNIQUE (tenant_id, branch_id, id)
);
CREATE UNIQUE INDEX uq_resource_zone_name ON resource_zones (tenant_id, branch_id, lower(trim(name)));

ALTER TABLE operational_resources ADD COLUMN zone_id UUID;
ALTER TABLE operational_resources ADD CONSTRAINT fk_resource_zone_scope
    FOREIGN KEY (tenant_id, branch_id, zone_id)
    REFERENCES resource_zones (tenant_id, branch_id, id) ON DELETE RESTRICT;
CREATE INDEX idx_resources_zone ON operational_resources (tenant_id, branch_id, zone_id);

CREATE TABLE resource_floor_plans (
    tenant_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    zone_id UUID NOT NULL,
    width INTEGER NOT NULL CHECK (width BETWEEN 200 AND 3000),
    height INTEGER NOT NULL CHECK (height BETWEEN 200 AND 3000),
    schema_version INTEGER NOT NULL DEFAULT 1,
    version BIGINT NOT NULL DEFAULT 0,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by UUID NOT NULL,
    PRIMARY KEY (tenant_id, branch_id, zone_id),
    CONSTRAINT fk_floor_plan_zone_scope FOREIGN KEY (tenant_id, branch_id, zone_id)
        REFERENCES resource_zones (tenant_id, branch_id, id) ON DELETE CASCADE
);
