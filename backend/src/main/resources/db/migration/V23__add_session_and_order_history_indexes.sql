-- V23__add_session_and_order_history_indexes.sql
-- Composite indexes supporting branch-scoped history listing and date-range filtering
-- for sessions (ORDER BY start_time DESC) and orders (ORDER BY created_at DESC).

CREATE INDEX IF NOT EXISTS idx_sessions_tenant_branch_start_time
    ON sessions (tenant_id, branch_id, start_time DESC);

CREATE INDEX IF NOT EXISTS idx_orders_tenant_branch_created_at
    ON orders (tenant_id, branch_id, created_at DESC);
