-- Existing duplicate ACTIVE rows must be resolved deliberately before migration.
CREATE UNIQUE INDEX uq_tenant_configuration_active ON tenant_configurations (tenant_id) WHERE status = 'ACTIVE';
ALTER TABLE tenant_configurations ALTER COLUMN status SET DEFAULT 'DRAFT';
ALTER TABLE tenant_configurations ADD CONSTRAINT ck_tenant_configuration_status CHECK (status IN ('DRAFT', 'ACTIVE', 'ARCHIVED'));
ALTER TABLE sessions ADD COLUMN configuration_snapshot JSONB;
