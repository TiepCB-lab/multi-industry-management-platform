ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID,
    actor_username VARCHAR(100),
    target_tenant_id UUID,
    target_type VARCHAR(50) NOT NULL,
    target_id UUID,
    action VARCHAR(80) NOT NULL,
    outcome VARCHAR(20) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_admin_audit_created_at ON admin_audit_logs (created_at DESC, id ASC);
CREATE INDEX idx_admin_audit_tenant_id ON admin_audit_logs (target_tenant_id);
CREATE INDEX idx_admin_audit_action_outcome ON admin_audit_logs (action, outcome);
