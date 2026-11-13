"""
Module biến đổi dữ liệu (Transform) và kiểm định chất lượng (Data Quality Gate).
"""
import logging
import pandas as pd
from datetime import datetime

logger = logging.getLogger(__name__)

def generate_dim_dates(start_date=None, end_date=None):
    """
    Sinh dữ liệu cho bảng chiều dim_date (YYYYMMDD).
    """
    if start_date is None:
        start_date = datetime.now().date()
    if end_date is None:
        end_date = start_date

    dates = pd.date_range(start=start_date, end=end_date)
    records = []
    for dt in dates:
        date_key = int(dt.strftime("%Y%m%d"))
        records.append({
            "date_key": date_key,
            "full_date": dt.date(),
            "day_of_week": dt.dayofweek + 1,
            "day_name": dt.strftime("%A"),
            "month": dt.month,
            "quarter": (dt.month - 1) // 3 + 1,
            "year": dt.year,
            "is_weekend": dt.dayofweek >= 5
        })
    return pd.DataFrame(records)

def transform_daily_revenue(orders_df):
    """
    Biến đổi và tổng hợp doanh thu hàng ngày theo chi nhánh (fact_daily_revenue).
    """
    if orders_df.empty:
        logger.info("Không có dữ liệu đơn hàng để biến đổi doanh thu.")
        return pd.DataFrame()

    df = orders_df.copy()
    df["created_at"] = pd.to_datetime(df["created_at"])
    df["date_key"] = df["created_at"].dt.strftime("%Y%m%d").astype(int)

    # Đảm bảo các cột số học có kiểu float chuẩn
    for col in ["subtotal", "time_charge", "tax_amount", "discount_amount", "total_amount"]:
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)

    # Nhóm theo tenant_id, branch_id, date_key
    grouped = df.groupby(["tenant_id", "branch_id", "date_key"])

    results = []
    for (tenant_id, branch_id, date_key), group in grouped:
        completed = group[group["status"] == "COMPLETED"]
        cancelled = group[group["status"] == "CANCELLED"]

        total_rev = completed["total_amount"].sum()
        prod_rev = completed["subtotal"].sum()
        time_rev = completed["time_charge"].sum()
        completed_count = len(completed)
        cancelled_count = len(cancelled)
        avg_order = (total_rev / completed_count) if completed_count > 0 else 0.0

        # Data Quality Check: Không chấp nhận doanh thu âm
        if total_rev < 0:
            logger.warning("Cảnh báo Data Quality: Doanh thu âm phát hiện tại chi nhánh %s ngày %s", branch_id, date_key)
            total_rev = 0.0

        results.append({
            "date_key": date_key,
            "tenant_id": tenant_id,
            "branch_id": branch_id,
            "total_revenue": round(total_rev, 2),
            "product_revenue": round(prod_rev, 2),
            "time_service_revenue": round(time_rev, 2),
            "completed_orders_count": completed_count,
            "cancelled_orders_count": cancelled_count,
            "average_order_value": round(avg_order, 2),
            "updated_at": datetime.now()
        })

    revenue_fact_df = pd.DataFrame(results)
    logger.info("Đã biến đổi %d bản ghi fact_daily_revenue", len(revenue_fact_df))
    return revenue_fact_df

def transform_resource_utilization(sessions_df, available_hours_per_day=16.0):
    """
    Tính toán tỷ lệ lấp đầy bàn/phòng trong ngày (fact_resource_utilization).
    """
    if sessions_df.empty:
        logger.info("Không có dữ liệu phiên sử dụng để biến đổi.")
        return pd.DataFrame()

    df = sessions_df.copy()
    df["start_time"] = pd.to_datetime(df["start_time"])
    df["date_key"] = df["start_time"].dt.strftime("%Y%m%d").astype(int)
    df["duration_minutes"] = pd.to_numeric(df["duration_minutes"], errors="coerce").fillna(0)

    grouped = df.groupby(["resource_id", "date_key"])
    results = []

    for (resource_id, date_key), group in grouped:
        tenant_id = group["tenant_id"].iloc[0]
        branch_id = group["branch_id"].iloc[0]
        session_count = len(group)
        total_minutes = group["duration_minutes"].sum()
        occupied_hours = round(total_minutes / 60.0, 2)

        # Tính tỷ lệ phần trăm lấp đầy
        occupancy_rate = round((occupied_hours / available_hours_per_day) * 100.0, 2)
        if occupancy_rate > 100.0:
            occupancy_rate = 100.0

        results.append({
            "date_key": date_key,
            "tenant_id": tenant_id,
            "branch_id": branch_id,
            "resource_id": resource_id,
            "total_available_hours": available_hours_per_day,
            "total_occupied_hours": occupied_hours,
            "occupancy_rate_percentage": occupancy_rate,
            "session_count": session_count,
            "updated_at": datetime.now()
        })

    util_fact_df = pd.DataFrame(results)
    logger.info("Đã biến đổi %d bản ghi fact_resource_utilization", len(util_fact_df))
    return util_fact_df

def transform_product_sales(order_items_df, orders_df):
    """
    Tính toán lượng bán và doanh thu theo từng mặt hàng (fact_product_sales_daily).
    """
    if order_items_df.empty or orders_df.empty:
        return pd.DataFrame()

    # Đổi tên cột created_at của orders trước khi merge để tránh suffix _x/_y
    # (order_items cũng có created_at riêng cho thời điểm thêm món).
    orders_slim = orders_df[["order_id", "tenant_id", "branch_id", "status", "created_at"]].copy()
    orders_slim = orders_slim.rename(columns={"created_at": "order_created_at"})

    merged = pd.merge(
        order_items_df,
        orders_slim,
        on="order_id",
        how="inner",
        validate="many_to_one",
    )
    # Chỉ tính cho các đơn hàng COMPLETED
    merged = merged[merged["status"] == "COMPLETED"]
    if merged.empty:
        return pd.DataFrame()

    # Dùng ngày tạo đơn hàng (order_created_at) làm date_key — nhất quán với fact_daily_revenue
    merged["order_created_at"] = pd.to_datetime(merged["order_created_at"])
    merged["date_key"] = merged["order_created_at"].dt.strftime("%Y%m%d").astype(int)
    merged["quantity"] = pd.to_numeric(merged["quantity"], errors="coerce").fillna(0)
    merged["total_price"] = pd.to_numeric(merged["total_price"], errors="coerce").fillna(0.0)

    grouped = merged.groupby(["branch_id", "catalog_item_id", "date_key"])
    results = []

    for (branch_id, catalog_item_id, date_key), group in grouped:
        tenant_id = group["tenant_id"].iloc[0]
        qty_sold = int(group["quantity"].sum())
        total_sales = round(float(group["total_price"].sum()), 2)

        results.append({
            "date_key": date_key,
            "tenant_id": tenant_id,
            "branch_id": branch_id,
            "catalog_item_id": catalog_item_id,
            "quantity_sold": qty_sold,
            "total_sales_amount": total_sales,
            "updated_at": datetime.now()
        })

    sales_fact_df = pd.DataFrame(results)
    logger.info("Đã biến đổi %d bản ghi fact_product_sales_daily", len(sales_fact_df))
    return sales_fact_df
