CREATE TABLE employee_profile_branches (
    profile_id UUID NOT NULL REFERENCES employee_profiles(id),
    branch_id UUID NOT NULL REFERENCES branches(id),
    PRIMARY KEY (profile_id, branch_id)
);
INSERT INTO employee_profile_branches(profile_id, branch_id)
SELECT p.id, p.branch_id FROM employee_profiles p
WHERE p.user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM user_branches ub JOIN branches b ON b.id = ub.branch_id AND b.tenant_id = p.tenant_id
    WHERE ub.user_id = p.user_id
);
INSERT INTO employee_profile_branches(profile_id, branch_id)
SELECT p.id, ub.branch_id FROM employee_profiles p
JOIN user_branches ub ON ub.user_id = p.user_id
JOIN branches b ON b.id = ub.branch_id AND b.tenant_id = p.tenant_id
ON CONFLICT DO NOTHING;
CREATE INDEX employee_profile_branches_branch_idx ON employee_profile_branches(branch_id, profile_id);
