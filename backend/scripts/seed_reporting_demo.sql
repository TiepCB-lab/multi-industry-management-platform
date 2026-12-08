-- Optional sample data for isolated test/demo/local-dev databases only. Never run on production.
BEGIN;
DO $$
BEGIN
    IF current_database() !~ '(_test|_demo)$'
       AND NOT (current_database() = 'mimp_db' AND current_setting('mimp.allow_local_dev_seed', true) = 'true') THEN
        RAISE EXCEPTION 'Sample data requires a database name ending in _test or _demo (or local mimp_db with mimp.allow_local_dev_seed=true)';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM tenants WHERE is_system) THEN
        RAISE EXCEPTION 'System tenant not found; run Flyway migrations V1-V22 before seeding';
    END IF;
    IF EXISTS (SELECT 1 FROM tenants WHERE id IN (
        '33333333-0001-0000-0000-000000000001'::uuid,
        '33333333-0002-0000-0000-000000000002'::uuid,
        '33333333-0003-0000-0000-000000000003'::uuid,
        '33333333-0004-0000-0000-000000000004'::uuid
    )) THEN
        RAISE EXCEPTION 'Reporting demo data already exists in this database';
    END IF;
END $$;

-- 1. TENANTS (3 doanh nghiệp đầy đủ 3 ngành + 1 doanh nghiệp chưa có Owner để test cấp Owner)
INSERT INTO tenants (id, code, name, industry_type, status)
VALUES
    ('33333333-0001-0000-0000-000000000001', 'HIGHLAND_PHO_DEMO', 'Chuỗi Ẩm Thực Đất Việt', 'FNB_RESTAURANT', 'ACTIVE'),
    ('33333333-0002-0000-0000-000000000002', 'BILLIARDS_CLUB_DEMO', 'Hệ Thống Bi-a Victory', 'ENTERTAINMENT_BILLIARDS', 'ACTIVE'),
    ('33333333-0003-0000-0000-000000000003', 'KARAOKE_STAR_DEMO', 'Karaoke Ánh Sao', 'ENTERTAINMENT_KARAOKE', 'ACTIVE'),
    ('33333333-0004-0000-0000-000000000004', 'DEMO_NO_OWNER', 'Quán Mẫu Chờ Cấp Owner', 'FNB_RESTAURANT', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 2. BRANCHES (Doanh nghiệp 1: 3 CN, Doanh nghiệp 2: 3 CN, Doanh nghiệp 3: 2 CN)
INSERT INTO branches (id, tenant_id, code, name, address, phone, is_active)
VALUES
    ('33333333-0001-000b-0001-000000000001', '33333333-0001-0000-0000-000000000001', 'CN-HN1', 'Chi nhánh Hồ Gươm', '18 Đinh Tiên Hoàng, Hoàn Kiếm, Hà Nội', '0911000101', TRUE),
    ('33333333-0001-000b-0002-000000000002', '33333333-0001-0000-0000-000000000001', 'CN-HN2', 'Chi nhánh Cầu Giấy', '105 Trần Thái Tông, Cầu Giấy, Hà Nội', '0911000102', TRUE),
    ('33333333-0001-000b-0003-000000000003', '33333333-0001-0000-0000-000000000001', 'CN-HN3', 'Chi nhánh Hà Đông', '62 Quang Trung, Hà Đông, Hà Nội', '0911000103', TRUE),

    ('33333333-0002-000b-0001-000000000001', '33333333-0002-0000-0000-000000000002', 'CN-SG1', 'Victory Quận 1', '45 Nguyễn Trãi, Quận 1, TP.HCM', '0922000201', TRUE),
    ('33333333-0002-000b-0002-000000000002', '33333333-0002-0000-0000-000000000002', 'CN-SG2', 'Victory Quận 3', '210 Cách Mạng Tháng 8, Quận 3, TP.HCM', '0922000202', TRUE),
    ('33333333-0002-000b-0003-000000000003', '33333333-0002-0000-0000-000000000002', 'CN-SG3', 'Victory Bình Thạnh', '90 Điện Biên Phủ, Bình Thạnh, TP.HCM', '0922000203', TRUE),

    ('33333333-0003-000b-0001-000000000001', '33333333-0003-0000-0000-000000000003', 'CN-DN1', 'Ánh Sao Hải Châu', '78 Bạch Đằng, Hải Châu, Đà Nẵng', '0933000301', TRUE),
    ('33333333-0003-000b-0002-000000000002', '33333333-0003-0000-0000-000000000003', 'CN-DN2', 'Ánh Sao Sơn Trà', '142 Võ Nguyên Giáp, Sơn Trà, Đà Nẵng', '0933000302', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 3. USERS (Mật khẩu mặc định cho toàn bộ tài khoản mẫu: Password123!)
-- 3a. System Admin mẫu trên System Tenant (bỏ qua nếu username sysadmin đã tồn tại)
INSERT INTO users (id, tenant_id, username, password_hash, full_name, email, status, must_change_password)
SELECT '33333333-0000-000a-0001-000000000001', id, 'sysadmin',
       '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy',
       'Quản trị nền tảng (Demo)', 'sysadmin@demo.vn', 'ACTIVE', FALSE
FROM tenants WHERE is_system
ON CONFLICT (username) DO NOTHING;

INSERT INTO user_roles (user_id, role)
SELECT '33333333-0000-000a-0001-000000000001', 'ROLE_SYSTEM_ADMIN'
WHERE EXISTS (SELECT 1 FROM users WHERE id = '33333333-0000-000a-0001-000000000001')
ON CONFLICT (user_id, role) DO NOTHING;

-- 3b. Owner, Manager và Cashier cho cả 3 ngành (fnbowner, biaowner, karaokeowner)
INSERT INTO users (id, tenant_id, username, password_hash, full_name, email, status, must_change_password)
VALUES
    ('33333333-0001-000a-0001-000000000001', '33333333-0001-0000-0000-000000000001', 'fnbowner', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Trần Minh Đức (Chủ F&B)', 'fnbowner@demo.vn', 'ACTIVE', FALSE),
    ('33333333-0001-000a-0002-000000000002', '33333333-0001-0000-0000-000000000001', 'fnbmanager', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Lê Thu Hà (QL Hồ Gươm)', 'fnbmanager@demo.vn', 'ACTIVE', FALSE),
    ('33333333-0001-000a-0003-000000000003', '33333333-0001-0000-0000-000000000001', 'fnbcashier', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Nguyễn Mai Linh (Thu ngân F&B)', 'fnbcashier@demo.vn', 'ACTIVE', FALSE),

    ('33333333-0002-000a-0001-000000000001', '33333333-0002-0000-0000-000000000002', 'biaowner', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Nguyễn Hoàng Nam (Chủ Bi-a)', 'biaowner@demo.vn', 'ACTIVE', FALSE),
    ('33333333-0002-000a-0002-000000000002', '33333333-0002-0000-0000-000000000002', 'biamanager', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Phạm Quốc Bảo (QL Q1)', 'biamanager@demo.vn', 'ACTIVE', FALSE),
    ('33333333-0002-000a-0003-000000000003', '33333333-0002-0000-0000-000000000002', 'biacashier', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Trịnh Quốc Huy (Thu ngân Bi-a)', 'biacashier@demo.vn', 'ACTIVE', FALSE),

    ('33333333-0003-000a-0001-000000000001', '33333333-0003-0000-0000-000000000003', 'karaokeowner', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Võ Khánh Linh (Chủ Karaoke)', 'karaokeowner@demo.vn', 'ACTIVE', FALSE),
    ('33333333-0003-000a-0002-000000000002', '33333333-0003-0000-0000-000000000003', 'karaokemanager', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Đặng Tuấn Anh (QL Hải Châu)', 'karaokemanager@demo.vn', 'ACTIVE', FALSE),
    ('33333333-0003-000a-0003-000000000003', '33333333-0003-0000-0000-000000000003', 'karaokecashier', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Bùi Thảo Vy (Thu ngân Karaoke)', 'karaokecashier@demo.vn', 'ACTIVE', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_roles (user_id, role)
VALUES
    ('33333333-0001-000a-0001-000000000001', 'ROLE_BUSINESS_OWNER'),
    ('33333333-0001-000a-0002-000000000002', 'ROLE_BRANCH_MANAGER'),
    ('33333333-0001-000a-0003-000000000003', 'ROLE_CASHIER'),
    ('33333333-0002-000a-0001-000000000001', 'ROLE_BUSINESS_OWNER'),
    ('33333333-0002-000a-0002-000000000002', 'ROLE_BRANCH_MANAGER'),
    ('33333333-0002-000a-0003-000000000003', 'ROLE_CASHIER'),
    ('33333333-0003-000a-0001-000000000001', 'ROLE_BUSINESS_OWNER'),
    ('33333333-0003-000a-0002-000000000002', 'ROLE_BRANCH_MANAGER'),
    ('33333333-0003-000a-0003-000000000003', 'ROLE_CASHIER')
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO user_branches (user_id, branch_id)
VALUES
    ('33333333-0001-000a-0001-000000000001', '33333333-0001-000b-0001-000000000001'),
    ('33333333-0001-000a-0001-000000000001', '33333333-0001-000b-0002-000000000002'),
    ('33333333-0001-000a-0001-000000000001', '33333333-0001-000b-0003-000000000003'),
    ('33333333-0001-000a-0002-000000000002', '33333333-0001-000b-0001-000000000001'),
    ('33333333-0001-000a-0003-000000000003', '33333333-0001-000b-0001-000000000001'),

    ('33333333-0002-000a-0001-000000000001', '33333333-0002-000b-0001-000000000001'),
    ('33333333-0002-000a-0001-000000000001', '33333333-0002-000b-0002-000000000002'),
    ('33333333-0002-000a-0001-000000000001', '33333333-0002-000b-0003-000000000003'),
    ('33333333-0002-000a-0002-000000000002', '33333333-0002-000b-0001-000000000001'),
    ('33333333-0002-000a-0003-000000000003', '33333333-0002-000b-0001-000000000001'),

    ('33333333-0003-000a-0001-000000000001', '33333333-0003-000b-0001-000000000001'),
    ('33333333-0003-000a-0001-000000000001', '33333333-0003-000b-0002-000000000002'),
    ('33333333-0003-000a-0002-000000000002', '33333333-0003-000b-0001-000000000001'),
    ('33333333-0003-000a-0003-000000000003', '33333333-0003-000b-0001-000000000001')
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- 3c. EMPLOYEE PROFILES (liên kết tài khoản + 1 hồ sơ chưa cấp tài khoản mỗi ngành để test luồng Nhân viên)
INSERT INTO employee_profiles (id, tenant_id, branch_id, full_name, phone, job_title, active, user_id)
VALUES
    ('33333333-0001-0009-0001-000000000001', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0001-000000000001', 'Lê Thu Hà (QL Hồ Gươm)', '0911000201', 'Quản lý chi nhánh', TRUE, '33333333-0001-000a-0002-000000000002'),
    ('33333333-0001-0009-0002-000000000002', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0001-000000000001', 'Nguyễn Mai Linh (Thu ngân F&B)', '0911000202', 'Thu ngân', TRUE, '33333333-0001-000a-0003-000000000003'),
    ('33333333-0001-0009-0003-000000000003', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0001-000000000001', 'Đỗ Minh Quân (Chờ cấp tài khoản)', '0911000203', 'Thu ngân', TRUE, NULL),

    ('33333333-0002-0009-0001-000000000001', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0001-000000000001', 'Phạm Quốc Bảo (QL Q1)', '0922000301', 'Quản lý chi nhánh', TRUE, '33333333-0002-000a-0002-000000000002'),
    ('33333333-0002-0009-0002-000000000002', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0001-000000000001', 'Trịnh Quốc Huy (Thu ngân Bi-a)', '0922000302', 'Thu ngân', TRUE, '33333333-0002-000a-0003-000000000003'),
    ('33333333-0002-0009-0003-000000000003', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0001-000000000001', 'Lý Gia Bảo (Chờ cấp tài khoản)', '0922000303', 'Thu ngân', TRUE, NULL),

    ('33333333-0003-0009-0001-000000000001', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0001-000000000001', 'Đặng Tuấn Anh (QL Hải Châu)', '0933000401', 'Quản lý chi nhánh', TRUE, '33333333-0003-000a-0002-000000000002'),
    ('33333333-0003-0009-0002-000000000002', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0001-000000000001', 'Bùi Thảo Vy (Thu ngân Karaoke)', '0933000402', 'Thu ngân', TRUE, '33333333-0003-000a-0003-000000000003'),
    ('33333333-0003-0009-0003-000000000003', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0001-000000000001', 'Huỳnh Nhật Minh (Chờ cấp tài khoản)', '0933000403', 'Thu ngân', TRUE, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO employee_profile_branches (profile_id, branch_id)
SELECT id, branch_id FROM employee_profiles
WHERE tenant_id IN (
    '33333333-0001-0000-0000-000000000001',
    '33333333-0002-0000-0000-000000000002',
    '33333333-0003-0000-0000-000000000003'
)
ON CONFLICT (profile_id, branch_id) DO NOTHING;

-- 4. TENANT CONFIGURATIONS (ACTIVE)
INSERT INTO tenant_configurations (id, tenant_id, version, schema_data, status, activated_at, activated_by)
VALUES
    (
        '33333333-0001-000c-0001-000000000001',
        '33333333-0001-0000-0000-000000000001',
        'v1.0',
        '{"enabledModules":{"moduleSessions":false},"resourceTypes":[{"code":"TABLE_FNB","supportsSession":false}],"fsmRules":[{"from":"OPEN","event":"MODIFY_ITEMS","to":"OPEN"},{"from":"OPEN","event":"CHECKOUT_REQUEST","to":"PENDING_PAYMENT"},{"from":"PENDING_PAYMENT","event":"PAYMENT_SUCCESS","to":"COMPLETED"},{"from":"OPEN","event":"CANCEL_ORDER","to":"CANCELLED"},{"from":"AVAILABLE","event":"START_SESSION","to":"OCCUPIED"},{"from":"AVAILABLE","event":"ASSIGN_ORDER","to":"OCCUPIED"},{"from":"OCCUPIED","event":"RELEASE_RESOURCE","to":"AVAILABLE"},{"from":"MAINTENANCE","event":"SET_AVAILABLE","to":"AVAILABLE"},{"from":"RESERVED","event":"CANCEL_RESERVATION","to":"AVAILABLE"}]}'::jsonb,
        'ACTIVE',
        CURRENT_TIMESTAMP,
        'system'
    ),
    (
        '33333333-0002-000c-0001-000000000002',
        '33333333-0002-0000-0000-000000000002',
        'v1.0',
        '{"enabledModules":{"moduleSessions":true},"resourceTypes":[{"code":"TABLE_BILLIARDS","supportsSession":true}],"fsmRules":[{"from":"ACTIVE","event":"END_SESSION","to":"COMPLETED"},{"from":"ACTIVE","event":"CANCEL_SESSION","to":"CANCELLED"},{"from":"OPEN","event":"MODIFY_ITEMS","to":"OPEN"},{"from":"OPEN","event":"CHECKOUT_REQUEST","to":"PENDING_PAYMENT"},{"from":"PENDING_PAYMENT","event":"PAYMENT_SUCCESS","to":"COMPLETED"},{"from":"OPEN","event":"CANCEL_ORDER","to":"CANCELLED"},{"from":"AVAILABLE","event":"START_SESSION","to":"OCCUPIED"},{"from":"AVAILABLE","event":"ASSIGN_ORDER","to":"OCCUPIED"},{"from":"OCCUPIED","event":"RELEASE_RESOURCE","to":"AVAILABLE"},{"from":"AVAILABLE","event":"SET_MAINTENANCE","to":"MAINTENANCE"},{"from":"MAINTENANCE","event":"SET_AVAILABLE","to":"AVAILABLE"},{"from":"AVAILABLE","event":"RESERVE_RESOURCE","to":"RESERVED"},{"from":"RESERVED","event":"CANCEL_RESERVATION","to":"AVAILABLE"}]}'::jsonb,
        'ACTIVE',
        CURRENT_TIMESTAMP,
        'system'
    ),
    (
        '33333333-0003-000c-0001-000000000003',
        '33333333-0003-0000-0000-000000000003',
        'v1.0',
        '{"enabledModules":{"moduleSessions":true},"resourceTypes":[{"code":"ROOM_KARAOKE","supportsSession":true}],"fsmRules":[{"from":"ACTIVE","event":"END_SESSION","to":"COMPLETED"},{"from":"ACTIVE","event":"CANCEL_SESSION","to":"CANCELLED"},{"from":"OPEN","event":"MODIFY_ITEMS","to":"OPEN"},{"from":"OPEN","event":"CHECKOUT_REQUEST","to":"PENDING_PAYMENT"},{"from":"PENDING_PAYMENT","event":"PAYMENT_SUCCESS","to":"COMPLETED"},{"from":"OPEN","event":"CANCEL_ORDER","to":"CANCELLED"},{"from":"AVAILABLE","event":"START_SESSION","to":"OCCUPIED"},{"from":"AVAILABLE","event":"ASSIGN_ORDER","to":"OCCUPIED"},{"from":"OCCUPIED","event":"RELEASE_RESOURCE","to":"AVAILABLE"},{"from":"AVAILABLE","event":"SET_MAINTENANCE","to":"MAINTENANCE"},{"from":"MAINTENANCE","event":"SET_AVAILABLE","to":"AVAILABLE"},{"from":"AVAILABLE","event":"RESERVE_RESOURCE","to":"RESERVED"},{"from":"RESERVED","event":"CANCEL_RESERVATION","to":"AVAILABLE"}]}'::jsonb,
        'ACTIVE',
        CURRENT_TIMESTAMP,
        'system'
    )
ON CONFLICT DO NOTHING;

-- 5. PRICING POLICIES
INSERT INTO pricing_policies (id, tenant_id, name, strategy_type, unit_duration_minutes, minimum_duration_minutes, rate_per_unit, rounding_mode, is_active)
VALUES
    ('33333333-0002-000d-0001-000000000001', '33333333-0002-0000-0000-000000000002', 'Bảng giá Bi-a Pro', 'TIME_BASED', 60, 15, 80000.00, 'CEILING', TRUE),
    ('33333333-0003-000d-0001-000000000001', '33333333-0003-0000-0000-000000000003', 'Bảng giá Phòng Karaoke VIP', 'TIME_BASED', 60, 30, 220000.00, 'CEILING', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 6. CATALOG ITEMS (4 mặt hàng / doanh nghiệp)
INSERT INTO catalog_items (id, tenant_id, code, name, category, unit, base_price, item_type, is_active)
VALUES
    ('33333333-0001-000e-0001-000000000001', '33333333-0001-0000-0000-000000000001', 'PHO_DAC_BIET', 'Phở bò đặc biệt', 'Món chính', 'bát', 65000.00, 'PRODUCT', TRUE),
    ('33333333-0001-000e-0002-000000000002', '33333333-0001-0000-0000-000000000001', 'BUN_CHA_HN', 'Bún chả Hà Nội', 'Món chính', 'suất', 55000.00, 'PRODUCT', TRUE),
    ('33333333-0001-000e-0003-000000000003', '33333333-0001-0000-0000-000000000001', 'CAFE_MUOI', 'Cà phê muối', 'Đồ uống', 'ly', 38000.00, 'PRODUCT', TRUE),
    ('33333333-0001-000e-0004-000000000004', '33333333-0001-0000-0000-000000000001', 'TRA_SEN_VANG', 'Trà sen vàng', 'Đồ uống', 'ly', 45000.00, 'PRODUCT', TRUE),

    ('33333333-0002-000e-0001-000000000001', '33333333-0002-0000-0000-000000000002', 'BIA_HEINEKEN', 'Bia Heineken ướp lạnh', 'Đồ uống', 'lon', 35000.00, 'PRODUCT', TRUE),
    ('33333333-0002-000e-0002-000000000002', '33333333-0002-0000-0000-000000000002', 'STING_DAU', 'Nước tăng lực Sting', 'Đồ uống', 'chai', 22000.00, 'PRODUCT', TRUE),
    ('33333333-0002-000e-0003-000000000003', '33333333-0002-0000-0000-000000000002', 'KHOAI_LAC', 'Khoai tây chiên lắc phô mai', 'Đồ ăn nhẹ', 'đĩa', 48000.00, 'PRODUCT', TRUE),
    ('33333333-0002-000e-0004-000000000004', '33333333-0002-0000-0000-000000000002', 'NUOC_KHOANG', 'Nước khoáng Lavie', 'Đồ uống', 'chai', 15000.00, 'PRODUCT', TRUE),

    ('33333333-0003-000e-0001-000000000001', '33333333-0003-0000-0000-000000000003', 'COMBO_TRAI_CAY', 'Đĩa trái cây tổng hợp VIP', 'Đồ ăn', 'đĩa', 160000.00, 'PRODUCT', TRUE),
    ('33333333-0003-000e-0002-000000000002', '33333333-0003-0000-0000-000000000003', 'THAP_BIA_TIGER', 'Tháp bia Tiger lạnh', 'Đồ uống', 'tháp', 280000.00, 'PRODUCT', TRUE),
    ('33333333-0003-000e-0003-000000000003', '33333333-0003-0000-0000-000000000003', 'BO_KHO_VIP', 'Khô bò xé cay', 'Đồ ăn nhẹ', 'đĩa', 85000.00, 'PRODUCT', TRUE),
    ('33333333-0003-000e-0004-000000000004', '33333333-0003-0000-0000-000000000003', 'COCA_COLA', 'Coca-Cola lon', 'Đồ uống', 'lon', 25000.00, 'PRODUCT', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 7. OPERATIONAL RESOURCES (3 tài nguyên mỗi chi nhánh)
INSERT INTO operational_resources (id, tenant_id, branch_id, code, name, resource_type, capacity, status, pricing_policy_id, version)
VALUES
    ('33333333-0001-000f-0101-000000000001', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0001-000000000001', 'BAN-01', 'Bàn 01 - Tầng 1', 'TABLE_FNB', 4, 'AVAILABLE', NULL, 0),
    ('33333333-0001-000f-0102-000000000002', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0001-000000000001', 'BAN-02', 'Bàn 02 - Tầng 1', 'TABLE_FNB', 4, 'AVAILABLE', NULL, 0),
    ('33333333-0001-000f-0103-000000000003', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0001-000000000001', 'BAN-03', 'Bàn 03 - Gia đình', 'TABLE_FNB', 6, 'AVAILABLE', NULL, 0),
    ('33333333-0001-000f-0201-000000000001', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0002-000000000002', 'BAN-01', 'Bàn 01 - Sảnh', 'TABLE_FNB', 4, 'AVAILABLE', NULL, 0),
    ('33333333-0001-000f-0202-000000000002', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0002-000000000002', 'BAN-02', 'Bàn 02 - Sảnh', 'TABLE_FNB', 4, 'AVAILABLE', NULL, 0),
    ('33333333-0001-000f-0203-000000000003', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0002-000000000002', 'BAN-03', 'Bàn 03 - Ban công', 'TABLE_FNB', 6, 'AVAILABLE', NULL, 0),
    ('33333333-0001-000f-0301-000000000001', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0003-000000000003', 'BAN-01', 'Bàn 01 - Khu A', 'TABLE_FNB', 4, 'AVAILABLE', NULL, 0),
    ('33333333-0001-000f-0302-000000000002', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0003-000000000003', 'BAN-02', 'Bàn 02 - Khu A', 'TABLE_FNB', 4, 'AVAILABLE', NULL, 0),
    ('33333333-0001-000f-0303-000000000003', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0003-000000000003', 'BAN-03', 'Bàn 03 - Khu B', 'TABLE_FNB', 6, 'AVAILABLE', NULL, 0),

    ('33333333-0002-000f-0101-000000000001', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0001-000000000001', 'BIA-01', 'Bàn Pool 01', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),
    ('33333333-0002-000f-0102-000000000002', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0001-000000000001', 'BIA-02', 'Bàn Pool 02', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),
    ('33333333-0002-000f-0103-000000000003', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0001-000000000001', 'BIA-03', 'Bàn Carom VIP', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),
    ('33333333-0002-000f-0201-000000000001', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0002-000000000002', 'BIA-01', 'Bàn Pool 01', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),
    ('33333333-0002-000f-0202-000000000002', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0002-000000000002', 'BIA-02', 'Bàn Pool 02', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),
    ('33333333-0002-000f-0203-000000000003', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0002-000000000002', 'BIA-03', 'Bàn Libre 03', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),
    ('33333333-0002-000f-0301-000000000001', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0003-000000000003', 'BIA-01', 'Bàn Pool 01', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),
    ('33333333-0002-000f-0302-000000000002', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0003-000000000003', 'BIA-02', 'Bàn Pool 02', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),
    ('33333333-0002-000f-0303-000000000003', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0003-000000000003', 'BIA-03', 'Bàn Thi Đấu 03', 'TABLE_BILLIARDS', 4, 'AVAILABLE', '33333333-0002-000d-0001-000000000001', 0),

    ('33333333-0003-000f-0101-000000000001', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0001-000000000001', 'KARA-01', 'Phòng Ruby 01', 'ROOM_KARAOKE', 8, 'AVAILABLE', '33333333-0003-000d-0001-000000000001', 0),
    ('33333333-0003-000f-0102-000000000002', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0001-000000000001', 'KARA-02', 'Phòng Diamond 02', 'ROOM_KARAOKE', 12, 'AVAILABLE', '33333333-0003-000d-0001-000000000001', 0),
    ('33333333-0003-000f-0103-000000000003', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0001-000000000001', 'KARA-03', 'Phòng Royal 03', 'ROOM_KARAOKE', 16, 'AVAILABLE', '33333333-0003-000d-0001-000000000001', 0),
    ('33333333-0003-000f-0201-000000000001', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0002-000000000002', 'KARA-01', 'Phòng Ocean 01', 'ROOM_KARAOKE', 8, 'AVAILABLE', '33333333-0003-000d-0001-000000000001', 0),
    ('33333333-0003-000f-0202-000000000002', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0002-000000000002', 'KARA-02', 'Phòng Coral 02', 'ROOM_KARAOKE', 10, 'AVAILABLE', '33333333-0003-000d-0001-000000000001', 0),
    ('33333333-0003-000f-0203-000000000003', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0002-000000000002', 'KARA-03', 'Phòng Sunset 03', 'ROOM_KARAOKE', 15, 'AVAILABLE', '33333333-0003-000d-0001-000000000001', 0)
ON CONFLICT (id) DO NOTHING;

-- 7b. KHU VỰC & SƠ ĐỒ MẶT BẰNG MẪU (F17) cho chi nhánh đầu tiên mỗi ngành
INSERT INTO resource_zones (id, tenant_id, branch_id, name, sort_order)
VALUES
    ('33333333-0001-0007-0001-000000000001', '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0001-000000000001', 'Tầng 1 - Sảnh chính', 1),
    ('33333333-0002-0007-0001-000000000001', '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0001-000000000001', 'Khu Pool & Carom', 1),
    ('33333333-0003-0007-0001-000000000001', '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0001-000000000001', 'Khu Phòng VIP', 1)
ON CONFLICT (id) DO NOTHING;

UPDATE operational_resources SET zone_id = '33333333-0001-0007-0001-000000000001'
WHERE id IN ('33333333-0001-000f-0101-000000000001', '33333333-0001-000f-0102-000000000002', '33333333-0001-000f-0103-000000000003');
UPDATE operational_resources SET zone_id = '33333333-0002-0007-0001-000000000001'
WHERE id IN ('33333333-0002-000f-0101-000000000001', '33333333-0002-000f-0102-000000000002', '33333333-0002-000f-0103-000000000003');
UPDATE operational_resources SET zone_id = '33333333-0003-0007-0001-000000000001'
WHERE id IN ('33333333-0003-000f-0101-000000000001', '33333333-0003-000f-0102-000000000002', '33333333-0003-000f-0103-000000000003');

INSERT INTO resource_floor_plans (tenant_id, branch_id, zone_id, width, height, schema_version, items, updated_by)
VALUES
    (
        '33333333-0001-0000-0000-000000000001', '33333333-0001-000b-0001-000000000001', '33333333-0001-0007-0001-000000000001',
        840, 480, 1,
        '[{"id":"fp-fnb-1","kind":"RESOURCE","resourceId":"33333333-0001-000f-0101-000000000001","label":"Bàn 01","x":80,"y":80,"width":140,"height":90,"rotation":0,"shape":"RECT"},{"id":"fp-fnb-2","kind":"RESOURCE","resourceId":"33333333-0001-000f-0102-000000000002","label":"Bàn 02","x":280,"y":80,"width":140,"height":90,"rotation":0,"shape":"RECT"},{"id":"fp-fnb-3","kind":"RESOURCE","resourceId":"33333333-0001-000f-0103-000000000003","label":"Bàn 03","x":480,"y":80,"width":160,"height":100,"rotation":0,"shape":"ROUND"}]'::jsonb,
        '33333333-0001-000a-0001-000000000001'
    ),
    (
        '33333333-0002-0000-0000-000000000002', '33333333-0002-000b-0001-000000000001', '33333333-0002-0007-0001-000000000001',
        840, 480, 1,
        '[{"id":"fp-bia-1","kind":"RESOURCE","resourceId":"33333333-0002-000f-0101-000000000001","label":"Pool 01","x":70,"y":90,"width":170,"height":100,"rotation":0,"shape":"RECT"},{"id":"fp-bia-2","kind":"RESOURCE","resourceId":"33333333-0002-000f-0102-000000000002","label":"Pool 02","x":300,"y":90,"width":170,"height":100,"rotation":0,"shape":"RECT"},{"id":"fp-bia-3","kind":"RESOURCE","resourceId":"33333333-0002-000f-0103-000000000003","label":"Carom VIP","x":530,"y":90,"width":170,"height":100,"rotation":0,"shape":"RECT"}]'::jsonb,
        '33333333-0002-000a-0001-000000000001'
    ),
    (
        '33333333-0003-0000-0000-000000000003', '33333333-0003-000b-0001-000000000001', '33333333-0003-0007-0001-000000000001',
        840, 480, 1,
        '[{"id":"fp-kara-1","kind":"RESOURCE","resourceId":"33333333-0003-000f-0101-000000000001","label":"Ruby 01","x":70,"y":80,"width":180,"height":120,"rotation":0,"shape":"RECT"},{"id":"fp-kara-2","kind":"RESOURCE","resourceId":"33333333-0003-000f-0102-000000000002","label":"Diamond 02","x":300,"y":80,"width":180,"height":120,"rotation":0,"shape":"RECT"},{"id":"fp-kara-3","kind":"RESOURCE","resourceId":"33333333-0003-000f-0103-000000000003","label":"Royal 03","x":530,"y":80,"width":200,"height":130,"rotation":0,"shape":"RECT"}]'::jsonb,
        '33333333-0003-000a-0001-000000000001'
    )
ON CONFLICT (tenant_id, branch_id, zone_id) DO NOTHING;

-- 7c. NHẬT KÝ QUẢN TRỊ MẪU (ADMIN.4 — không chứa mật khẩu/secret)
INSERT INTO admin_audit_logs (actor_user_id, actor_username, target_tenant_id, target_type, target_id, action, outcome, metadata, created_at)
VALUES
    ('33333333-0000-000a-0001-000000000001', 'sysadmin', '33333333-0001-0000-0000-000000000001', 'TENANT', '33333333-0001-0000-0000-000000000001', 'TENANT_PROVISION', 'SUCCESS', '{"tenantCode":"HIGHLAND_PHO_DEMO","industryType":"FNB_RESTAURANT","ownerUsername":"fnbowner"}'::jsonb, CURRENT_TIMESTAMP - INTERVAL '3 hours'),
    ('33333333-0000-000a-0001-000000000001', 'sysadmin', '33333333-0002-0000-0000-000000000002', 'TENANT', '33333333-0002-0000-0000-000000000002', 'TENANT_PROVISION', 'SUCCESS', '{"tenantCode":"BILLIARDS_CLUB_DEMO","industryType":"ENTERTAINMENT_BILLIARDS","ownerUsername":"biaowner"}'::jsonb, CURRENT_TIMESTAMP - INTERVAL '2 hours'),
    ('33333333-0000-000a-0001-000000000001', 'sysadmin', '33333333-0003-0000-0000-000000000003', 'TENANT', '33333333-0003-0000-0000-000000000003', 'TENANT_PROVISION', 'SUCCESS', '{"tenantCode":"KARAOKE_STAR_DEMO","industryType":"ENTERTAINMENT_KARAOKE","ownerUsername":"karaokeowner"}'::jsonb, CURRENT_TIMESTAMP - INTERVAL '1 hour');

-- 8. ANALYTICS DIMENSIONS
INSERT INTO analytics.dim_date (date_key, full_date, day_of_week, day_name, month, quarter, year, is_weekend)
SELECT
    to_char(d, 'YYYYMMDD')::INT,
    d::DATE,
    EXTRACT(ISODOW FROM d)::INT,
    trim(to_char(d, 'Day')),
    EXTRACT(MONTH FROM d)::INT,
    EXTRACT(QUARTER FROM d)::INT,
    EXTRACT(YEAR FROM d)::INT,
    EXTRACT(ISODOW FROM d)::INT IN (6, 7)
FROM generate_series(
    (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE - 365,
    (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE,
    INTERVAL '1 day'
) AS d
ON CONFLICT (date_key) DO NOTHING;

INSERT INTO analytics.dim_tenant (tenant_id, tenant_name, industry_type, is_active)
SELECT id, name, industry_type, TRUE
FROM tenants
WHERE id IN (
    '33333333-0001-0000-0000-000000000001',
    '33333333-0002-0000-0000-000000000002',
    '33333333-0003-0000-0000-000000000003'
)
ON CONFLICT (tenant_id) DO NOTHING;

INSERT INTO analytics.dim_branch (branch_id, tenant_id, branch_name, city, is_active)
SELECT id, tenant_id, name, address, is_active
FROM branches
WHERE tenant_id IN (
    '33333333-0001-0000-0000-000000000001',
    '33333333-0002-0000-0000-000000000002',
    '33333333-0003-0000-0000-000000000003'
)
ON CONFLICT (branch_id) DO NOTHING;

INSERT INTO analytics.dim_resource (resource_id, tenant_id, branch_id, resource_name, resource_type, capacity)
SELECT id, tenant_id, branch_id, name, resource_type, capacity
FROM operational_resources
WHERE tenant_id IN (
    '33333333-0001-0000-0000-000000000001',
    '33333333-0002-0000-0000-000000000002',
    '33333333-0003-0000-0000-000000000003'
)
ON CONFLICT (resource_id) DO NOTHING;

INSERT INTO analytics.dim_catalog_item (catalog_item_id, tenant_id, item_code, item_name, category, unit)
SELECT id, tenant_id, code, name, category, unit
FROM catalog_items
WHERE tenant_id IN (
    '33333333-0001-0000-0000-000000000001',
    '33333333-0002-0000-0000-000000000002',
    '33333333-0003-0000-0000-000000000003'
)
ON CONFLICT (catalog_item_id) DO NOTHING;

-- 9. SINH DỮ LIỆU GIAO DỊCH 365 NGÀY + TỔNG HỢP DATA MART ĐỒNG BỘ 100%
DO $$
DECLARE
    v_today DATE := (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE;
    v_day_offset INT;
    v_date DATE;
    v_dow INT;
    v_branch RECORD;
    v_order_idx INT;
    v_completed_cnt INT;
    v_has_cancel BOOLEAN;
    v_res_id UUID;
    v_sess_id UUID;
    v_ord_id UUID;
    v_order_ts TIMESTAMPTZ;
    v_duration_min INT;
    v_time_charge NUMERIC(15, 2);
    v_subtotal NUMERIC(15, 2);
    v_item1 RECORD;
    v_item2 RECORD;
    v_qty1 INT;
    v_qty2 INT;
    v_pay_method TEXT;
    v_loaded_rows INT := 0;
BEGIN
    IF EXISTS (
        SELECT 1 FROM orders WHERE tenant_id = '33333333-0001-0000-0000-000000000001'
    ) THEN
        RETURN;
    END IF;

    FOR v_day_offset IN 0..364 LOOP
        v_date := v_today - v_day_offset;
        v_dow := EXTRACT(ISODOW FROM v_date)::INT;

        FOR v_branch IN
            SELECT b.id AS branch_id, b.tenant_id, b.code AS branch_code, t.industry_type,
                   CASE b.code
                       WHEN 'CN-HN1' THEN 5
                       WHEN 'CN-HN2' THEN 4
                       WHEN 'CN-HN3' THEN 2
                       WHEN 'CN-SG1' THEN 4
                       WHEN 'CN-SG2' THEN 3
                       WHEN 'CN-SG3' THEN 2
                       WHEN 'CN-DN1' THEN 3
                       ELSE 2
                   END AS base_orders,
                   ROW_NUMBER() OVER (ORDER BY b.tenant_id, b.code) AS branch_seq
            FROM branches b
            JOIN tenants t ON t.id = b.tenant_id
            WHERE b.tenant_id IN (
                '33333333-0001-0000-0000-000000000001',
                '33333333-0002-0000-0000-000000000002',
                '33333333-0003-0000-0000-000000000003'
            )
            ORDER BY b.tenant_id, b.code
        LOOP
            v_completed_cnt := v_branch.base_orders
                + CASE WHEN v_dow IN (6, 7) THEN 2 ELSE 0 END
                + CASE WHEN v_day_offset < 90 THEN 1 ELSE 0 END
                + ((v_day_offset * 7 + v_branch.branch_seq * 3) % 2);

            FOR v_order_idx IN 1..v_completed_cnt LOOP
                v_ord_id := gen_random_uuid();
                v_order_ts := (v_date::TIMESTAMP + make_interval(hours => 10 + ((v_order_idx * 2 + v_day_offset) % 11), mins => (v_order_idx * 13) % 60))
                    AT TIME ZONE 'Asia/Ho_Chi_Minh';

                SELECT id INTO v_res_id
                FROM operational_resources
                WHERE branch_id = v_branch.branch_id
                ORDER BY code
                OFFSET ((v_order_idx + v_day_offset) % 3) LIMIT 1;

                v_sess_id := NULL;
                v_time_charge := 0.00;
                IF v_branch.industry_type <> 'FNB_RESTAURANT' THEN
                    v_sess_id := gen_random_uuid();
                    v_duration_min := 60 + (((v_day_offset + v_order_idx) % 4) * 30);
                    IF v_branch.industry_type = 'ENTERTAINMENT_BILLIARDS' THEN
                        v_time_charge := (v_duration_min / 60.0) * 80000.00;
                        INSERT INTO sessions (id, tenant_id, branch_id, resource_id, order_id, pricing_policy_id, pricing_snapshot, start_time, end_time, duration_minutes, time_charge, status, created_at, updated_at)
                        VALUES (
                            v_sess_id, v_branch.tenant_id, v_branch.branch_id, v_res_id, v_ord_id,
                            '33333333-0002-000d-0001-000000000001',
                            '{"name":"Bảng giá Bi-a Pro","ratePerUnit":80000,"unitMinutes":60}'::jsonb,
                            v_order_ts - make_interval(mins => v_duration_min), v_order_ts, v_duration_min, v_time_charge, 'COMPLETED', v_order_ts, v_order_ts
                        );
                    ELSE
                        v_time_charge := (v_duration_min / 60.0) * 220000.00;
                        INSERT INTO sessions (id, tenant_id, branch_id, resource_id, order_id, pricing_policy_id, pricing_snapshot, start_time, end_time, duration_minutes, time_charge, status, created_at, updated_at)
                        VALUES (
                            v_sess_id, v_branch.tenant_id, v_branch.branch_id, v_res_id, v_ord_id,
                            '33333333-0003-000d-0001-000000000001',
                            '{"name":"Bảng giá Phòng Karaoke VIP","ratePerUnit":220000,"unitMinutes":60}'::jsonb,
                            v_order_ts - make_interval(mins => v_duration_min), v_order_ts, v_duration_min, v_time_charge, 'COMPLETED', v_order_ts, v_order_ts
                        );
                    END IF;
                END IF;

                SELECT id, code, name, base_price INTO v_item1
                FROM catalog_items
                WHERE tenant_id = v_branch.tenant_id
                ORDER BY code
                OFFSET ((v_order_idx + v_day_offset) % 4) LIMIT 1;

                SELECT id, code, name, base_price INTO v_item2
                FROM catalog_items
                WHERE tenant_id = v_branch.tenant_id
                ORDER BY code
                OFFSET ((v_order_idx + v_day_offset + 1) % 4) LIMIT 1;

                v_qty1 := 1 + ((v_day_offset + v_order_idx) % 3);
                v_qty2 := 1 + ((v_day_offset * 2 + v_order_idx) % 2);
                v_subtotal := (v_item1.base_price * v_qty1) + (v_item2.base_price * v_qty2);

                INSERT INTO orders (id, tenant_id, branch_id, resource_id, session_id, order_number, status, subtotal, time_charge, tax_amount, discount_amount, total_amount, created_at, created_by, updated_at, updated_by)
                VALUES (
                    v_ord_id, v_branch.tenant_id, v_branch.branch_id, v_res_id, v_sess_id,
                    format('SEED-%s-%s-%s', v_branch.branch_code, to_char(v_date, 'YYYYMMDD'), v_order_idx),
                    'COMPLETED', v_subtotal, v_time_charge, 0.00, 0.00, v_subtotal + v_time_charge,
                    v_order_ts, 'seed_demo', v_order_ts, 'seed_demo'
                );

                INSERT INTO order_items (id, order_id, catalog_item_id, item_code_snapshot, item_name_snapshot, unit_price_snapshot, quantity, total_price, created_at)
                VALUES
                    (gen_random_uuid(), v_ord_id, v_item1.id, v_item1.code, v_item1.name, v_item1.base_price, v_qty1, v_item1.base_price * v_qty1, v_order_ts),
                    (gen_random_uuid(), v_ord_id, v_item2.id, v_item2.code, v_item2.name, v_item2.base_price, v_qty2, v_item2.base_price * v_qty2, v_order_ts);

                v_pay_method := CASE (v_order_idx + v_day_offset) % 3
                    WHEN 0 THEN 'CASH'
                    WHEN 1 THEN 'TRANSFER'
                    ELSE 'CARD'
                END;

                INSERT INTO payment_records (id, tenant_id, order_id, idempotency_key, payment_method, amount_paid, payment_status, transaction_reference, recorded_at, recorded_by)
                VALUES (
                    gen_random_uuid(), v_branch.tenant_id, v_ord_id,
                    'SEED-PAY-' || v_ord_id::TEXT,
                    v_pay_method, v_subtotal + v_time_charge, 'SUCCESS',
                    'TXN-SEED-' || substring(v_ord_id::TEXT, 1, 8),
                    v_order_ts, 'seed_demo'
                );
            END LOOP;

            v_has_cancel := ((v_day_offset + v_branch.branch_seq) % 5) = 0;
            IF v_has_cancel THEN
                v_order_ts := (v_date::TIMESTAMP + INTERVAL '14 hours') AT TIME ZONE 'Asia/Ho_Chi_Minh';
                INSERT INTO orders (id, tenant_id, branch_id, resource_id, order_number, status, cancel_reason, subtotal, time_charge, tax_amount, discount_amount, total_amount, created_at, created_by, updated_at, updated_by)
                VALUES (
                    gen_random_uuid(), v_branch.tenant_id, v_branch.branch_id, NULL,
                    format('SEED-%s-%s-C1', v_branch.branch_code, to_char(v_date, 'YYYYMMDD')),
                    'CANCELLED', 'Khách hủy trước khi phục vụ', 0.00, 0.00, 0.00, 0.00, 0.00,
                    v_order_ts, 'seed_demo', v_order_ts, 'seed_demo'
                );
            END IF;
        END LOOP;
    END LOOP;

    -- Tổng hợp fact_daily_revenue từ dữ liệu OLTP vừa nạp (đối soát lệch = 0)
    INSERT INTO analytics.fact_daily_revenue (
        date_key, tenant_id, branch_id, total_revenue, product_revenue, time_service_revenue,
        completed_orders_count, cancelled_orders_count, average_order_value
    )
    SELECT
        to_char((o.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE, 'YYYYMMDD')::INT AS date_key,
        o.tenant_id,
        o.branch_id,
        COALESCE(SUM(CASE WHEN o.status = 'COMPLETED' THEN o.total_amount ELSE 0 END), 0.00),
        COALESCE(SUM(CASE WHEN o.status = 'COMPLETED' THEN o.subtotal ELSE 0 END), 0.00),
        COALESCE(SUM(CASE WHEN o.status = 'COMPLETED' THEN o.time_charge ELSE 0 END), 0.00),
        COUNT(*) FILTER (WHERE o.status = 'COMPLETED'),
        COUNT(*) FILTER (WHERE o.status = 'CANCELLED'),
        CASE
            WHEN COUNT(*) FILTER (WHERE o.status = 'COMPLETED') > 0
            THEN ROUND(SUM(CASE WHEN o.status = 'COMPLETED' THEN o.total_amount ELSE 0 END) / COUNT(*) FILTER (WHERE o.status = 'COMPLETED'), 2)
            ELSE 0.00
        END
    FROM orders o
    WHERE o.tenant_id IN (
        '33333333-0001-0000-0000-000000000001',
        '33333333-0002-0000-0000-000000000002',
        '33333333-0003-0000-0000-000000000003'
    )
    GROUP BY to_char((o.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE, 'YYYYMMDD')::INT, o.tenant_id, o.branch_id
    ON CONFLICT (tenant_id, branch_id, date_key) DO NOTHING;

    -- Tổng hợp fact_product_sales_daily
    INSERT INTO analytics.fact_product_sales_daily (
        date_key, tenant_id, branch_id, catalog_item_id, quantity_sold, total_sales_amount
    )
    SELECT
        to_char((o.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE, 'YYYYMMDD')::INT AS date_key,
        o.tenant_id,
        o.branch_id,
        oi.catalog_item_id,
        SUM(oi.quantity),
        SUM(oi.total_price)
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status = 'COMPLETED'
      AND o.tenant_id IN (
          '33333333-0001-0000-0000-000000000001',
          '33333333-0002-0000-0000-000000000002',
          '33333333-0003-0000-0000-000000000003'
      )
    GROUP BY to_char((o.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE, 'YYYYMMDD')::INT, o.tenant_id, o.branch_id, oi.catalog_item_id
    ON CONFLICT (branch_id, catalog_item_id, date_key) DO NOTHING;

    -- Tổng hợp fact_resource_utilization cho Bi-a và Karaoke
    INSERT INTO analytics.fact_resource_utilization (
        date_key, tenant_id, branch_id, resource_id, total_available_hours,
        total_occupied_hours, occupancy_rate_percentage, session_count
    )
    SELECT
        to_char((s.end_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE, 'YYYYMMDD')::INT AS date_key,
        s.tenant_id,
        s.branch_id,
        s.resource_id,
        16.00,
        ROUND(SUM(s.duration_minutes)::NUMERIC / 60.0, 2),
        LEAST(100.00, ROUND((SUM(s.duration_minutes)::NUMERIC / 60.0 / 16.00) * 100.0, 2)),
        COUNT(*)
    FROM sessions s
    WHERE s.status = 'COMPLETED'
      AND s.tenant_id IN (
          '33333333-0002-0000-0000-000000000002',
          '33333333-0003-0000-0000-000000000003'
      )
    GROUP BY to_char((s.end_time AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE, 'YYYYMMDD')::INT, s.tenant_id, s.branch_id, s.resource_id
    ON CONFLICT (resource_id, date_key) DO NOTHING;

    SELECT COUNT(*) INTO v_loaded_rows
    FROM orders
    WHERE tenant_id IN (
        '33333333-0001-0000-0000-000000000001',
        '33333333-0002-0000-0000-000000000002',
        '33333333-0003-0000-0000-000000000003'
    );

    INSERT INTO analytics.etl_batch_log (
        batch_id, started_at, completed_at, status, last_extracted_timestamp,
        records_extracted, records_loaded
    )
    VALUES (
        gen_random_uuid(), CURRENT_TIMESTAMP - INTERVAL '2 seconds', CURRENT_TIMESTAMP,
        'SUCCESS', CURRENT_TIMESTAMP, v_loaded_rows, v_loaded_rows
    );
END $$;

COMMIT;
