-- Legacy role values were accepted without the ROLE_ prefix by the security filter.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM employee_profiles p
        JOIN user_roles r ON r.user_id = p.user_id
        JOIN users u ON u.id = r.user_id
        WHERE r.role = 'SYSTEM_ADMIN' AND NOT EXISTS (
            SELECT 1 FROM tenants t WHERE t.id = u.tenant_id AND t.is_system
        )
    ) THEN
        RAISE EXCEPTION 'Legacy system admin is linked to an employee profile; resolve the link before migration';
    END IF;
END $$;

UPDATE users SET tenant_id = (SELECT id FROM tenants WHERE is_system), auth_version = auth_version + 1
WHERE tenant_id <> (SELECT id FROM tenants WHERE is_system)
  AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = users.id AND r.role = 'SYSTEM_ADMIN');
