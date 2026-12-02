"""
Module nạp dữ liệu lũy thừa (Idempotent Load) vào schema analytics (Data Mart).
Đáp ứng yêu cầu WBS 6.1 (TV2):
- Nạp dữ liệu vào bảng Fact theo đúng grain với cơ chế ON CONFLICT DO UPDATE (Idempotent).
- Bao bọc toàn bộ mẻ nạp trong một Transaction nguyên tử (Atomic Batch Load).
- Đảm bảo checkpoint và trạng thái chỉ cập nhật khi thành công.
"""
import logging
from typing import Any
import pandas as pd
try:
    from sqlalchemy import text  # type: ignore
except ImportError:
    def text(query: str):
        """Fallback hàm text query."""
        return query

logger = logging.getLogger(__name__)


def _execute_upsert(target: Any, query: Any, records: list[dict]) -> None:
    """
    Thực thi truy vấn nạp dữ liệu trên Connection hoặc Engine.
    Nếu target là Connection (trong transaction batch), thực thi trực tiếp.
    Nếu target là Engine, mở một transaction độc lập qua target.begin().
    """
    if not records:
        return
    if hasattr(target, "connect") and hasattr(target, "begin"):
        with target.begin() as conn:
            conn.execute(query, records)
    else:
        target.execute(query, records)


def load_dim_dates(target: Any, dim_dates_df: pd.DataFrame) -> int:
    """
    Nạp dữ liệu vào analytics.dim_date (Idempotent: DO NOTHING nếu đã tồn tại).
    """
    if dim_dates_df.empty:
        return 0

    query = text("""
        INSERT INTO analytics.dim_date (
            date_key, full_date, day_of_week, day_name, month, quarter, year, is_weekend
        ) VALUES (
            :date_key, :full_date, :day_of_week, :day_name, :month, :quarter, :year, :is_weekend
        )
        ON CONFLICT (date_key) DO NOTHING;
    """)
    records = dim_dates_df.to_dict(orient="records")
    _execute_upsert(target, query, records)
    logger.info("Đã nạp %d bản ghi vào analytics.dim_date", len(records))
    return len(records)


def load_dimensions(target: Any, dims: dict) -> None:
    """
    Đồng bộ dữ liệu bảng chiều (Dimensions) từ schema public sang analytics.
    """
    if not dims:
        return
    logger.info("Bắt đầu đồng bộ các bảng chiều sang schema analytics...")

    # 1. dim_tenant
    if "tenants" in dims and not dims["tenants"].empty:
        tenant_records = [
            {
                "tenant_id": r["tenant_id"],
                "tenant_name": r["tenant_name"],
                "industry_type": r.get("industry_type"),
                "is_active": bool(r.get("is_active", True)),
            }
            for r in dims["tenants"].to_dict(orient="records")
        ]
        q_tenant = text("""
            INSERT INTO analytics.dim_tenant (tenant_id, tenant_name, industry_type, is_active)
            VALUES (:tenant_id, :tenant_name, :industry_type, :is_active)
            ON CONFLICT (tenant_id) DO UPDATE SET
                tenant_name = EXCLUDED.tenant_name,
                industry_type = COALESCE(EXCLUDED.industry_type, analytics.dim_tenant.industry_type),
                is_active = EXCLUDED.is_active;
        """)
        _execute_upsert(target, q_tenant, tenant_records)

    # 2. dim_branch
    if "branches" in dims and not dims["branches"].empty:
        branch_records = [
            {
                "branch_id": r["branch_id"],
                "tenant_id": r["tenant_id"],
                "branch_name": r["branch_name"],
                "city": r.get("city"),
                "is_active": bool(r.get("is_active", True)),
            }
            for r in dims["branches"].to_dict(orient="records")
        ]
        q_branch = text("""
            INSERT INTO analytics.dim_branch (branch_id, tenant_id, branch_name, city, is_active)
            VALUES (:branch_id, :tenant_id, :branch_name, :city, :is_active)
            ON CONFLICT (branch_id) DO UPDATE SET
                branch_name = EXCLUDED.branch_name,
                city = EXCLUDED.city,
                is_active = EXCLUDED.is_active;
        """)
        _execute_upsert(target, q_branch, branch_records)

    # 3. dim_resource
    if "resources" in dims and not dims["resources"].empty:
        q_res = text("""
            INSERT INTO analytics.dim_resource (resource_id, tenant_id, branch_id, resource_name, resource_type, capacity)
            VALUES (:resource_id, :tenant_id, :branch_id, :resource_name, :resource_type, :capacity)
            ON CONFLICT (resource_id) DO UPDATE SET
                resource_name = EXCLUDED.resource_name,
                resource_type = EXCLUDED.resource_type,
                capacity = EXCLUDED.capacity;
        """)
        _execute_upsert(target, q_res, dims["resources"].to_dict(orient="records"))

    # 4. dim_catalog_item
    if "catalog" in dims and not dims["catalog"].empty:
        q_cat = text("""
            INSERT INTO analytics.dim_catalog_item (catalog_item_id, tenant_id, item_code, item_name, unit)
            VALUES (:catalog_item_id, :tenant_id, :item_code, :item_name, :unit)
            ON CONFLICT (catalog_item_id) DO UPDATE SET
                item_code = EXCLUDED.item_code,
                item_name = EXCLUDED.item_name,
                unit = EXCLUDED.unit;
        """)
        _execute_upsert(target, q_cat, dims["catalog"].to_dict(orient="records"))

    logger.info("Đồng bộ các bảng chiều hoàn tất.")


def load_fact_daily_revenue(target: Any, revenue_df: pd.DataFrame) -> int:
    """
    Nạp dữ liệu vào analytics.fact_daily_revenue theo grain (tenant_id, branch_id, date_key).
    Cơ chế ON CONFLICT DO UPDATE đảm bảo tính lũy thừa (Idempotent).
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
    _execute_upsert(target, query, records)
    logger.info("Đã nạp/cập nhật lũy thừa %d bản ghi vào analytics.fact_daily_revenue", len(records))
    return len(records)


def load_fact_resource_utilization(target: Any, util_df: pd.DataFrame) -> int:
    """
    Nạp dữ liệu vào analytics.fact_resource_utilization theo grain (resource_id, date_key).
    Cơ chế ON CONFLICT DO UPDATE đảm bảo tính lũy thừa (Idempotent).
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
    _execute_upsert(target, query, records)
    logger.info("Đã nạp/cập nhật lũy thừa %d bản ghi vào analytics.fact_resource_utilization", len(records))
    return len(records)


def load_fact_product_sales(target: Any, sales_df: pd.DataFrame) -> int:
    """
    Nạp dữ liệu vào analytics.fact_product_sales_daily theo grain (branch_id, catalog_item_id, date_key).
    Cơ chế ON CONFLICT DO UPDATE đảm bảo tính lũy thừa (Idempotent).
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
    _execute_upsert(target, query, records)
    logger.info("Đã nạp/cập nhật lũy thừa %d bản ghi vào analytics.fact_product_sales_daily", len(records))
    return len(records)


def load_batch_idempotent(
    target: Any,
    dim_dates_df: pd.DataFrame,
    dims: dict,
    clean_rev: pd.DataFrame,
    clean_util: pd.DataFrame,
    clean_sales: pd.DataFrame
) -> tuple[int, int, int]:
    """
    Nạp toàn bộ dữ liệu bảng chiều và bảng Fact trong một Transaction nguyên tử (Atomic Batch Load).
    Nếu target là Engine, tự động bao bọc trong một transaction: nếu bất kỳ bảng nào nạp lỗi,
    PostgreSQL sẽ tự động rollback toàn bộ mẻ nạp.
    """
    def _do_load(conn: Any) -> tuple[int, int, int]:
        load_dim_dates(conn, dim_dates_df)
        load_dimensions(conn, dims)
        c_rev = load_fact_daily_revenue(conn, clean_rev)
        c_util = load_fact_resource_utilization(conn, clean_util)
        c_sales = load_fact_product_sales(conn, clean_sales)
        return c_rev, c_util, c_sales

    if hasattr(target, "connect") and hasattr(target, "begin"):
        with target.begin() as conn:
            return _do_load(conn)
    return _do_load(target)
