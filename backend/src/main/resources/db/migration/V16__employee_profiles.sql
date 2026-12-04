CREATE TABLE employee_profiles (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(30),
    job_title VARCHAR(100) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX employee_profiles_tenant_branch_idx ON employee_profiles(tenant_id, branch_id);
