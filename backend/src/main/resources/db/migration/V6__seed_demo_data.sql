-- V6__seed_demo_data.sql
-- Nạp dữ liệu khởi tạo mẫu cho 2 Tenant thí điểm:
-- 1. Quán Ẩm thực F&B: "Phở & Cafe Phố Cổ" (Tenant ID: 11111111-1111-1111-1111-111111111111)
-- 2. Dịch vụ Giải trí: "CLB Bi-a Hoàng Gia" (Tenant ID: 22222222-2222-2222-2222-222222222222)

-- 1. TENANTS
INSERT INTO tenants (id, code, name, industry_type, status)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'PHO_CAFE_PHO_CO', 'Phở & Cafe Phố Cổ', 'FNB', 'ACTIVE'),
    ('22222222-2222-2222-2222-222222222222', 'BIA_HOANG_GIA', 'CLB Bi-a Hoàng Gia', 'ENTERTAINMENT', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 2. BRANCHES
INSERT INTO branches (id, tenant_id, code, name, address, phone, is_active)
VALUES
    ('b1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'CN-01', 'Chi nhánh Hoàn Kiếm', '12 Hàng Buồm, Hoàn Kiếm, Hà Nội', '0901234567', TRUE),
    ('b2222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', 'CN-01', 'Chi nhánh Cầu Giấy', '88 Cầu Giấy, Hà Nội', '0907654321', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 3. USERS (Mật khẩu mặc định: Password123! mã hóa BCrypt cost 12)
INSERT INTO users (id, tenant_id, username, password_hash, full_name, email, status)
VALUES
    ('a0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'admin', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Quản trị viên Hệ thống', 'admin@example.com', 'ACTIVE'),
    ('a0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'cashier_billiards', '$2a$12$6CepUf4RKqwtfos8fv77FeAOnzSM8SDgohX6pj4sVlsS4iKNmKCJy', 'Nguyễn Văn A', 'cashier@example.com', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_roles (user_id, role)
VALUES
    ('a0000000-0000-0000-0000-000000000001', 'ROLE_SYSTEM_ADMIN'),
    ('a0000000-0000-0000-0000-000000000001', 'ROLE_BUSINESS_OWNER'),
    ('a0000000-0000-0000-0000-000000000002', 'ROLE_CASHIER')
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO user_branches (user_id, branch_id)
VALUES
    ('a0000000-0000-0000-0000-000000000001', 'b2222222-2222-2222-2222-222222222222'),
    ('a0000000-0000-0000-0000-000000000002', 'b2222222-2222-2222-2222-222222222222')
ON CONFLICT (user_id, branch_id) DO NOTHING;

-- 4. PRICING POLICIES (Bảng giá tính tiền theo giờ)
INSERT INTO pricing_policies (id, tenant_id, name, strategy_type, unit_duration_minutes, minimum_duration_minutes, rate_per_unit, rounding_mode, is_active)
VALUES
    ('d1111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'Bảng giá Bi-a Tiêu chuẩn', 'TIME_BASED', 60, 15, 60000.00, 'CEILING', TRUE),
    ('d2222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', 'Bảng giá Phòng Karaoke VIP', 'TIME_BASED', 60, 30, 180000.00, 'CEILING', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 5. CATALOG ITEMS (Món ăn, đồ uống, dịch vụ)
-- Fixture F&B
INSERT INTO catalog_items (id, tenant_id, code, name, category, unit, base_price, item_type, is_active)
VALUES
    ('c1111111-0001-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'PHO_BO', 'Phở bò tái nạm', 'Món ăn', 'bát', 55000.00, 'PRODUCT', TRUE),
    ('c1111111-0002-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'CAFE_SUA', 'Cà phê sữa đá', 'Cà phê', 'ly', 35000.00, 'PRODUCT', TRUE),
    ('c1111111-0003-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'TRA_DAO', 'Trà đào cam sả', 'Trà & Giải khát', 'ly', 45000.00, 'PRODUCT', TRUE),
    ('c1111111-0004-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'NUOC_SUOI', 'Nước suối tinh khiết', 'Đồ uống', 'chai', 15000.00, 'PRODUCT', TRUE)
ON CONFLICT (id) DO NOTHING;

-- Fixture Giải trí (Bi-a / Karaoke)
INSERT INTO catalog_items (id, tenant_id, code, name, category, unit, base_price, item_type, is_active)
VALUES
    ('c2222222-0001-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'REDBULL', 'Nước ngọt tăng lực Redbull', 'Nước ngọt', 'lon', 25000.00, 'PRODUCT', TRUE),
    ('c2222222-0002-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'SNACK_KHOAI', 'Khoai tây chiên giòn', 'Đồ ăn vặt', 'đĩa', 45000.00, 'PRODUCT', TRUE),
    ('c2222222-0003-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'KHAN_LANH', 'Khăn lạnh thơm', 'Dịch vụ', 'chiếc', 5000.00, 'SERVICE', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 6. OPERATIONAL RESOURCES (Bàn ăn, Bàn bi-a, Phòng karaoke)
-- Bàn ăn F&B
INSERT INTO operational_resources (id, tenant_id, branch_id, code, name, resource_type, capacity, status, version)
VALUES
    ('e1111111-0001-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'BAN-01', 'Bàn ăn 01', 'TABLE_FNB', 4, 'AVAILABLE', 0),
    ('e1111111-0002-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'BAN-02', 'Bàn ăn 02', 'TABLE_FNB', 4, 'AVAILABLE', 0),
    ('e1111111-0003-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'BAN-03', 'Bàn ăn 03', 'TABLE_FNB', 6, 'AVAILABLE', 0)
ON CONFLICT (id) DO NOTHING;

-- Bàn Bi-a & Phòng Karaoke (CLB Bi-a Hoàng Gia)
INSERT INTO operational_resources (id, tenant_id, branch_id, code, name, resource_type, capacity, status, pricing_policy_id, version)
VALUES
    ('e2222222-0001-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'BIA-01', 'Bàn Bi-a Lỗ 01', 'TABLE_BILLIARDS', 4, 'AVAILABLE', 'd1111111-1111-1111-1111-111111111111', 0),
    ('e2222222-0002-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'BIA-02', 'Bàn Bi-a Lỗ 02', 'TABLE_BILLIARDS', 4, 'AVAILABLE', 'd1111111-1111-1111-1111-111111111111', 0),
    ('e2222222-0003-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'KARA-VIP1', 'Phòng Karaoke Sapphire', 'ROOM_KARAOKE', 12, 'AVAILABLE', 'd2222222-2222-2222-2222-222222222222', 0)
ON CONFLICT (id) DO NOTHING;
