# 05. Thiết Kế Cơ Sở Dữ Liệu (Database Design)

> Cập nhật 10/12/2026: phần DDL bên dưới là thiết kế ban đầu, không phải dump schema hiện tại. Nguồn xác thực là các migration trong `backend/src/main/resources/db/migration/` đến V23. V19 bổ sung khu vực và sơ đồ; V20–V21 dành cho System Tenant và role admin cũ; V22 bổ sung bắt buộc đổi mật khẩu và nhật ký admin; V23 bổ sung chỉ mục lịch sử đơn/phiên. Không sửa migration đã áp dụng.

---

## 1. Chiến Lược Lưu Trữ & Phân Tách Dữ Liệu (Storage Strategy)

Hệ thống sử dụng cơ sở dữ liệu quan hệ **PostgreSQL 16+** làm kho lưu trữ chính thống với các nguyên tắc thiết kế bất biến:
1. **Phân tách Schema rõ ràng (Dual-Schema Design):**
   * Schema `public`: Chứa toàn bộ các bảng nghiệp vụ giao dịch vận hành hàng ngày (OLTP).
   * Schema `analytics`: Chứa các bảng chiều (Dimension) và bảng sự kiện (Fact) phục vụ báo cáo phân tích tổng hợp (OLAP) do Python ETL pipeline phụ trách.
2. **Cách ly Đa người thuê (Multi-Tenant Isolation):**
   * Các bảng nghiệp vụ chính mang phạm vi tenant; một số bảng con được xác định phạm vi thông qua bản ghi cha, không phải tất cả bảng đều có cột `tenant_id`. Kiểm tra truy vấn và quan hệ thực tế khi đánh giá cách ly.
   * Các chỉ mục theo tenant và chi nhánh được định nghĩa tùy bảng và truy vấn trong các migration hiện hành.
3. **Quy ước Kiểu Dữ Liệu Chuẩn Mực:**
   * **Định danh khóa chính:** Các bảng nghiệp vụ chính sử dụng UUID; kiểu khóa và giá trị mặc định cụ thể cần đối chiếu migration tương ứng.
   * **Tiền tệ (Money):** Các trường tiền nghiệp vụ dùng kiểu số chính xác `NUMERIC`; độ chính xác, giá trị mặc định và xử lý làm tròn tùy trường.
   * **Thời gian (Timestamp):** Các thời điểm nghiệp vụ cần đối chiếu kiểu cột và múi giờ trong migration và xử lý ứng dụng; báo cáo sử dụng ngày nghiệp vụ theo giờ Việt Nam.
   * **Trường kiểm toán (Audit Trail):** Các trường kiểm toán được định nghĩa tùy bảng; không phải bảng nào cũng có đủ `created_at`, `created_by`, `updated_at`, `updated_by`.

---

## 2. Sơ Đồ Thực Thể Quan Hệ (Entity-Relationship Diagram)

```mermaid
erDiagram
    TENANTS ||--o{ BRANCHES : owns
    TENANTS ||--o{ USERS : employs
    TENANTS ||--o{ TENANT_CONFIGURATIONS : configures
    TENANTS ||--o{ CATALOG_ITEMS : offers
    TENANTS ||--o{ PRICING_POLICIES : defines

    BRANCHES ||--o{ OPERATIONAL_RESOURCES : houses
    BRANCHES ||--o{ ORDERS : processes
    BRANCHES ||--o{ SESSIONS : conducts

    OPERATIONAL_RESOURCES ||--o{ SESSIONS : occupied_by
    OPERATIONAL_RESOURCES ||--o{ ORDERS : hosts

    SESSIONS ||--|| ORDERS : creates_and_links
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ PAYMENT_RECORDS : settled_by
    CATALOG_ITEMS ||--o{ ORDER_ITEMS : snapshotted_in

    TENANTS {
        uuid id PK
        varchar code UK
        varchar name
        varchar status
        varchar industry_type
    }
    BRANCHES {
        uuid id PK
        uuid tenant_id FK
        varchar code
        varchar name
        boolean is_active
    }
    OPERATIONAL_RESOURCES {
        uuid id PK
        uuid tenant_id FK
        uuid branch_id FK
        varchar code
        varchar name
        varchar resource_type
        varchar status
        uuid current_session_id
    }
    SESSIONS {
        uuid id PK
        uuid tenant_id FK
        uuid branch_id FK
        uuid resource_id FK
        uuid order_id FK
        timestamptz start_time
        timestamptz end_time
        numeric time_charge
        varchar status
    }
    ORDERS {
        uuid id PK
        uuid tenant_id FK
        uuid branch_id FK
        uuid resource_id FK
        uuid session_id FK
        varchar order_number UK
        varchar status
        numeric subtotal
        numeric time_charge
        numeric total_amount
    }
    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid catalog_item_id FK
        varchar item_name_snapshot
        numeric unit_price_snapshot
        integer quantity
        numeric total_price
    }
    PAYMENT_RECORDS {
        uuid id PK
        uuid tenant_id FK
        uuid order_id FK
        varchar idempotency_key UK
        varchar payment_method
        numeric amount_paid
        varchar payment_status
    }
```

---

## 3. Đặc Tả Chi Tiết Các Bảng & Ràng Buộc DDL (DDL Specifications)

### 3.1. Phân hệ Tổ chức & Người dùng

#### Bảng `tenants`
```sql
CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    industry_type VARCHAR(50) NOT NULL, -- FNB, ENTERTAINMENT
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, SUSPENDED
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(100)
);
```

#### Bảng `branches`
```sql
CREATE TABLE branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    address TEXT,
    phone VARCHAR(20),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(100),
    CONSTRAINT uq_branch_tenant_code UNIQUE (tenant_id, code)
);
CREATE INDEX idx_branches_tenant ON branches (tenant_id);
```

#### Bảng `users` & Phân quyền
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    username VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL, -- ROLE_BUSINESS_OWNER, ROLE_BRANCH_MANAGER, ROLE_CASHIER, ROLE_STAFF
    PRIMARY KEY (user_id, role)
);

CREATE TABLE user_branches (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, branch_id)
);
```

---

### 3.2. Phân hệ Cấu hình & Danh mục

#### Bảng `pricing_policies`
```sql
CREATE TABLE pricing_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    name VARCHAR(100) NOT NULL,
    strategy_type VARCHAR(50) NOT NULL, -- FIXED_PRICE, TIME_BASED
    unit_duration_minutes INT NOT NULL DEFAULT 60, -- Đơn vị tính cước (phút)
    minimum_duration_minutes INT NOT NULL DEFAULT 15, -- Thời gian tối thiểu
    rate_per_unit NUMERIC(15, 2) NOT NULL DEFAULT 0.00, -- Đơn giá mỗi block
    rounding_mode VARCHAR(20) NOT NULL DEFAULT 'CEILING', -- CEILING, FLOOR, HALF_UP
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

#### Bảng `catalog_items`
```sql
CREATE TABLE catalog_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    unit VARCHAR(30) NOT NULL,
    base_price NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    item_type VARCHAR(30) NOT NULL DEFAULT 'PRODUCT', -- PRODUCT, SERVICE
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_catalog_tenant_code UNIQUE (tenant_id, code)
);
CREATE INDEX idx_catalog_tenant_category ON catalog_items (tenant_id, category);
```

---

### 3.3. Phân hệ Vận hành: Tài nguyên, Phiên, Đơn hàng & Thanh toán

#### Bảng `operational_resources`
```sql
CREATE TABLE operational_resources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL, -- TABLE_FNB, TABLE_BILLIARDS, ROOM_KARAOKE
    capacity INT NOT NULL DEFAULT 4,
    status VARCHAR(30) NOT NULL DEFAULT 'AVAILABLE', -- AVAILABLE, OCCUPIED, MAINTENANCE, RESERVED
    pricing_policy_id UUID REFERENCES pricing_policies(id),
    current_session_id UUID,
    version BIGINT NOT NULL DEFAULT 0, -- Optimistic Locking
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_resource_branch_code UNIQUE (branch_id, code)
);
CREATE INDEX idx_resources_tenant_branch ON operational_resources (tenant_id, branch_id);
```

#### Bảng `sessions`
```sql
CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    resource_id UUID NOT NULL REFERENCES operational_resources(id) ON DELETE RESTRICT,
    order_id UUID, -- Liên kết 1-1 với Order
    pricing_policy_id UUID NOT NULL REFERENCES pricing_policies(id),
    pricing_snapshot JSONB NOT NULL, -- Lưu vết chính sách giá tại lúc mở phiên
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    duration_minutes INT DEFAULT 0,
    time_charge NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, COMPLETED, CANCELLED
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RÀNG BUỘC CHỐNG RACE CONDITION CỐT LÕI:
-- Đảm bảo 1 tài nguyên chỉ có duy nhất 1 phiên ACTIVE tại một thời điểm
CREATE UNIQUE INDEX uq_active_resource_session 
ON sessions (resource_id) 
WHERE status = 'ACTIVE';

CREATE INDEX idx_sessions_tenant_branch ON sessions (tenant_id, branch_id);
CREATE INDEX idx_sessions_start_time ON sessions (start_time);
```

#### Bảng `orders`
```sql
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    resource_id UUID REFERENCES operational_resources(id) ON DELETE SET NULL,
    session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
    order_number VARCHAR(100) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN', -- OPEN, PENDING_PAYMENT, COMPLETED, CANCELLED
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    time_charge NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    tax_amount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    discount_amount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    version BIGINT NOT NULL DEFAULT 0, -- Optimistic locking
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by VARCHAR(100),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(100),
    CONSTRAINT uq_order_tenant_number UNIQUE (tenant_id, order_number)
);
CREATE INDEX idx_orders_tenant_branch_status ON orders (tenant_id, branch_id, status);
CREATE INDEX idx_orders_created_at ON orders (created_at);
```

#### Bảng `order_items`
```sql
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE RESTRICT,
    item_code_snapshot VARCHAR(50) NOT NULL,
    item_name_snapshot VARCHAR(255) NOT NULL,
    unit_price_snapshot NUMERIC(15, 2) NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    total_price NUMERIC(15, 2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_order_items_order ON order_items (order_id);
```

#### Bảng `payment_records`
```sql
CREATE TABLE payment_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    idempotency_key VARCHAR(100) NOT NULL,
    payment_method VARCHAR(50) NOT NULL, -- CASH, CARD, TRANSFER
    amount_paid NUMERIC(15, 2) NOT NULL,
    payment_status VARCHAR(30) NOT NULL DEFAULT 'SUCCESS', -- SUCCESS, FAILED
    transaction_reference VARCHAR(100),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    recorded_by VARCHAR(100),
    CONSTRAINT uq_payment_idempotency UNIQUE (tenant_id, idempotency_key)
);
CREATE INDEX idx_payments_order ON payment_records (order_id);
CREATE INDEX idx_payments_tenant_date ON payment_records (tenant_id, recorded_at);
```

---

## 4. Chiến Lược Di Chuyển Schema Với Flyway (Flyway Migration Strategy)

Các tệp kịch bản SQL được lưu trữ tại `src/main/resources/db/migration` và thực thi tự động khi ứng dụng khởi chạy:

1. `V1__init_tenant_and_identity.sql`: Khởi tạo bảng `tenants`, `branches`, `users`, `user_roles`, `user_branches`.
2. `V2__init_catalog_and_pricing.sql`: Khởi tạo bảng `pricing_policies`, `catalog_items`.
3. `V3__init_resources_and_sessions.sql`: Khởi tạo bảng `operational_resources`, `sessions` kèm Partial Unique Index `uq_active_resource_session`.
4. `V4__init_orders_and_payments.sql`: Khởi tạo bảng `orders`, `order_items`, `payment_records` kèm chỉ mục tối ưu hóa.
5. `V5__init_configuration_and_fsm.sql`: Khởi tạo bảng `industry_templates`, `tenant_configurations`.
6. `V6__seed_demo_data.sql`: Dữ liệu mẫu khởi tạo cho 2 Tenant thí điểm (1 Nhà hàng F&B, 1 Quán Bi-a Entertainment).
