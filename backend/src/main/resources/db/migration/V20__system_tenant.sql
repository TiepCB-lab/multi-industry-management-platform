-- Preserve existing tenants and credentials; a dedicated marker identifies the platform tenant.
ALTER TABLE tenants ADD COLUMN is_system BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX uq_one_system_tenant ON tenants (is_system) WHERE is_system;

-- An employee profile belongs to a business tenant and must not silently be detached.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM employee_profiles p
        JOIN user_roles r ON r.user_id = p.user_id
        WHERE r.role = 'ROLE_SYSTEM_ADMIN'
    ) THEN
        RAISE EXCEPTION 'System admin is linked to an employee profile; resolve the link before migration';
    END IF;
END $$;

INSERT INTO tenants (id, code, name, industry_type, status, is_system)
VALUES (gen_random_uuid(), '__MIMP_SYSTEM__', 'MIMP Platform', 'FNB_RESTAURANT', 'ACTIVE', TRUE);

-- Keep memberships and roles for history; tenant-scoped membership checks exclude old branches.
UPDATE users SET tenant_id = (SELECT id FROM tenants WHERE is_system), auth_version = auth_version + 1
WHERE EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = users.id AND r.role = 'ROLE_SYSTEM_ADMIN');
