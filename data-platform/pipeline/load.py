"""
Module nạp dữ liệu lũy thừa (Idempotent Load) vào schema analytics (Data Mart).
"""
import logging

logger = logging.getLogger(__name__)

def load_fact_daily_revenue(engine, revenue_df):
    """
    Nạp dữ liệu vào analytics.fact_daily_revenue bằng cơ chế ON CONFLICT DO UPDATE.
    """
    # TODO: Sử dụng PostgreSQL INSERT ... ON CONFLICT (tenant_id, branch_id, date_key) DO UPDATE
    # TODO: Đảm bảo chạy lại mẻ (Retry) không làm nhân đôi số liệu
    pass

def load_fact_resource_utilization(engine, util_df):
    """
    Nạp dữ liệu vào analytics.fact_resource_utilization bằng cơ chế ON CONFLICT DO UPDATE.
    """
    # TODO: Sử dụng PostgreSQL INSERT ... ON CONFLICT (resource_id, date_key) DO UPDATE
    pass
