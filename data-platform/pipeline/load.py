"""
Module nạp dữ liệu lũy thừa (Idempotent Load) vào schema analytics (Data Mart).
"""
import logging
try:
    from sqlalchemy import text  # type: ignore
except ImportError:
    def text(query: str):
        """Fallback hàm text query."""
        return query

logger = logging.getLogger(__name__)

def load_dim_dates(engine, dim_dates_df):
    """
    Nạp dữ liệu vào analytics.dim_date (Idempotent: DO NOTHING nếu đã tồn tại).
    """
    if dim_dates_df.empty:
        return
        
    query = text("""
        INSERT INTO analytics.dim_date (
            date_key, full_date, day_of_week, day_name, month, quarter, year, is_weekend
        ) VALUES (
            :date_key, :full_date, :day_of_week, :day_name, :month, :quarter, :year, :is_weekend
        )
        ON CONFLICT (date_key) DO NOTHING;
    """)
    records = dim_dates_df.to_dict(orient="records")
    with engine.begin() as conn:
        conn.execute(query, records)
    logger.info("Đã nạp %d bản ghi vào analytics.dim_date", len(records))

def load_dimensions(engine, dims):
    """
    Đồng bộ dữ liệu bảng chiều (Dimensions) từ schema public sang analytics.
    """
    logger.info("Bắt đầu đồng bộ các bảng chiều sang schema analytics...")
    with engine.begin() as conn:
        # 1. dim_tenant
        if not dims["tenants"].empty:
            q_tenant = text("""
                INSERT INTO analytics.dim_tenant (tenant_id, tenant_name, is_active)
                VALUES (:tenant_id, :tenant_name, TRUE)
                ON CONFLICT (tenant_id) DO UPDATE SET
                    tenant_name = EXCLUDED.tenant_name;
            """)
            conn.execute(q_tenant, dims["tenants"].to_dict(orient="records"))

        # 2. dim_branch
        if not dims["branches"].empty:
            q_branch = text("""
                INSERT INTO analytics.dim_branch (branch_id, tenant_id, branch_name, city, is_active)
                VALUES (:branch_id, :tenant_id, :branch_name, :city, :is_active)
                ON CONFLICT (branch_id) DO UPDATE SET
                    branch_name = EXCLUDED.branch_name,
                    city = EXCLUDED.city,
                    is_active = EXCLUDED.is_active;
            """)
            conn.execute(q_branch, dims["branches"].to_dict(orient="records"))

        # 3. dim_resource
        if not dims["resources"].empty:
            q_res = text("""
                INSERT INTO analytics.dim_resource (resource_id, tenant_id, branch_id, resource_name, resource_type, capacity)
                VALUES (:resource_id, :tenant_id, :branch_id, :resource_name, :resource_type, :capacity)
                ON CONFLICT (resource_id) DO UPDATE SET
                    resource_name = EXCLUDED.resource_name,
                    resource_type = EXCLUDED.resource_type,
                    capacity = EXCLUDED.capacity;
            """)
            conn.execute(q_res, dims["resources"].to_dict(orient="records"))

        # 4. dim_catalog_item
        if not dims["catalog"].empty:
            q_cat = text("""
                INSERT INTO analytics.dim_catalog_item (catalog_item_id, tenant_id, item_code, item_name, unit)
                VALUES (:catalog_item_id, :tenant_id, :item_code, :item_name, :unit)
                ON CONFLICT (catalog_item_id) DO UPDATE SET
                    item_code = EXCLUDED.item_code,
                    item_name = EXCLUDED.item_name,
                    unit = EXCLUDED.unit;
            """)
            conn.execute(q_cat, dims["catalog"].to_dict(orient="records"))

    logger.info("Đồng bộ các bảng chiều hoàn tất.")

def load_fact_daily_revenue(engine, revenue_df):
    """
    Nạp dữ liệu vào analytics.fact_daily_revenue bằng cơ chế ON CONFLICT DO UPDATE (Idempotent).
    """
    if revenue_df.empty:
        return 0

    query = text("""
        INSERT INTO analytics.fact_daily_revenue (
            date_key, tenant_id, branch_id, total_revenue, product_revenue,
            time_service_revenue, completed_orders_count, cancelled_orders_count,
            average_order_value, updated_at
        ) VALUES (
            :date_key, :tenant_id, :branch_id, :total_revenue, :product_revenue,
            :time_service_revenue, :completed_orders_count, :cancelled_orders_count,
            :average_order_value, :updated_at
        )
        ON CONFLICT (tenant_id, branch_id, date_key) DO UPDATE SET
            total_revenue = EXCLUDED.total_revenue,
            product_revenue = EXCLUDED.product_revenue,
            time_service_revenue = EXCLUDED.time_service_revenue,
            completed_orders_count = EXCLUDED.completed_orders_count,
            cancelled_orders_count = EXCLUDED.cancelled_orders_count,
            average_order_value = EXCLUDED.average_order_value,
            updated_at = EXCLUDED.updated_at;
    """)
    records = revenue_df.to_dict(orient="records")
    with engine.begin() as conn:
        conn.execute(query, records)
    logger.info("Đã nạp/cập nhật lũy thừa %d bản ghi vào analytics.fact_daily_revenue", len(records))
    return len(records)

def load_fact_resource_utilization(engine, util_df):
    """
    Nạp dữ liệu vào analytics.fact_resource_utilization bằng cơ chế ON CONFLICT DO UPDATE.
    """
    if util_df.empty:
        return 0

    query = text("""
        INSERT INTO analytics.fact_resource_utilization (
            date_key, tenant_id, branch_id, resource_id, total_available_hours,
            total_occupied_hours, occupancy_rate_percentage, session_count, updated_at
        ) VALUES (
            :date_key, :tenant_id, :branch_id, :resource_id, :total_available_hours,
            :total_occupied_hours, :occupancy_rate_percentage, :session_count, :updated_at
        )
        ON CONFLICT (resource_id, date_key) DO UPDATE SET
            total_available_hours = EXCLUDED.total_available_hours,
            total_occupied_hours = EXCLUDED.total_occupied_hours,
            occupancy_rate_percentage = EXCLUDED.occupancy_rate_percentage,
            session_count = EXCLUDED.session_count,
            updated_at = EXCLUDED.updated_at;
    """)
    records = util_df.to_dict(orient="records")
    with engine.begin() as conn:
        conn.execute(query, records)
    logger.info("Đã nạp/cập nhật lũy thừa %d bản ghi vào analytics.fact_resource_utilization", len(records))
    return len(records)

def load_fact_product_sales(engine, sales_df):
    """
    Nạp dữ liệu vào analytics.fact_product_sales_daily bằng cơ chế ON CONFLICT DO UPDATE.
    """
    if sales_df.empty:
        return 0

    query = text("""
        INSERT INTO analytics.fact_product_sales_daily (
            date_key, tenant_id, branch_id, catalog_item_id,
            quantity_sold, total_sales_amount, updated_at
        ) VALUES (
            :date_key, :tenant_id, :branch_id, :catalog_item_id,
            :quantity_sold, :total_sales_amount, :updated_at
        )
        ON CONFLICT (branch_id, catalog_item_id, date_key) DO UPDATE SET
            quantity_sold = EXCLUDED.quantity_sold,
            total_sales_amount = EXCLUDED.total_sales_amount,
            updated_at = EXCLUDED.updated_at;
    """)
    records = sales_df.to_dict(orient="records")
    with engine.begin() as conn:
        conn.execute(query, records)
    logger.info("Đã nạp/cập nhật lũy thừa %d bản ghi vào analytics.fact_product_sales_daily", len(records))
    return len(records)
