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

def transform_daily_revenue(orders_df, tz="Asia/Ho_Chi_Minh"):
    """
    Biến đổi và tổng hợp doanh thu hàng ngày theo chi nhánh (fact_daily_revenue).
    - Chỉ tổng hợp các đơn hàng hoàn tất COMPLETED (bỏ qua OPEN/PENDING_PAYMENT/DRAFT).
    - Thống kê đơn hủy CANCELLED trong cancelled_orders_count nhưng không tính vào doanh thu.
    - Tách biệt rõ ràng product_revenue (món ăn/uống) và time_service_revenue (cước giờ).
    - Thống nhất xử lý thuế (tax_amount) và giảm giá (discount_amount).
    - Chuẩn hóa ngày theo múi giờ tz (mặc định Asia/Ho_Chi_Minh) để tránh lệch ngày do UTC.
    """
    if orders_df.empty:
        logger.info("Không có dữ liệu đơn hàng để biến đổi doanh thu.")
        return pd.DataFrame()

    df = orders_df.copy()

    # Chuẩn hóa múi giờ và sinh date_key
    created_at = pd.to_datetime(df["created_at"])
    if tz:
        if created_at.dt.tz is None:
            created_at = created_at.dt.tz_localize("UTC").dt.tz_convert(tz)
        else:
            created_at = created_at.dt.tz_convert(tz)
    df["date_key"] = created_at.dt.strftime("%Y%m%d").astype(int)

    # Đảm bảo các cột số học có kiểu float chuẩn
    for col in ["subtotal", "time_charge", "tax_amount", "discount_amount", "total_amount"]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)
        else:
            df[col] = 0.0

    # Lọc chỉ các trạng thái đơn có ý nghĩa thống kê (COMPLETED hoặc CANCELLED)
    # Bỏ qua OPEN, PENDING_PAYMENT chưa hoàn thành
    if "status" in df.columns:
        df = df[df["status"].isin(["COMPLETED", "CANCELLED"])]
        if df.empty:
            logger.info("Không có đơn hàng COMPLETED hoặc CANCELLED để biến đổi.")
            return pd.DataFrame()

    # Nhóm theo tenant_id, branch_id, date_key
    grouped = df.groupby(["tenant_id", "branch_id", "date_key"])

    results = []
    for (tenant_id, branch_id, date_key), group in grouped:
        completed = group[group["status"] == "COMPLETED"]
        cancelled = group[group["status"] == "CANCELLED"]

        completed_count = len(completed)
        cancelled_count = len(cancelled)

        if completed_count == 0 and cancelled_count == 0:
            continue

        prod_rev = float(completed["subtotal"].sum())
        time_rev = float(completed["time_charge"].sum())
        tax_total = float(completed["tax_amount"].sum())
        disc_total = float(completed["discount_amount"].sum())

        # Thống nhất tổng doanh thu: ưu tiên total_amount từ đơn; nếu 0 thì tính từ subtotal + time + tax - disc
        if "total_amount" in completed.columns and (completed["total_amount"] != 0).any():
            total_rev = float(completed["total_amount"].sum())
        else:
            total_rev = prod_rev + time_rev + tax_total - disc_total

        # Data Quality Check: Không chấp nhận doanh thu âm
        if total_rev < 0:
            logger.warning("Cảnh báo Data Quality: Doanh thu âm phát hiện tại chi nhánh %s ngày %s", branch_id, date_key)
            total_rev = 0.0

        avg_order = (total_rev / completed_count) if completed_count > 0 else 0.0

        results.append({
            "date_key": int(date_key),
            "tenant_id": tenant_id,
            "branch_id": branch_id,
            "total_revenue": round(total_rev, 2),
            "product_revenue": round(prod_rev, 2),
            "time_service_revenue": round(time_rev, 2),
            "completed_orders_count": int(completed_count),
            "cancelled_orders_count": int(cancelled_count),
            "average_order_value": round(avg_order, 2),
            "updated_at": datetime.now()
        })

    revenue_fact_df = pd.DataFrame(results)
    logger.info("Đã biến đổi %d bản ghi fact_daily_revenue", len(revenue_fact_df))
    return revenue_fact_df

def transform_resource_utilization(sessions_df, available_hours_per_day=16.0, tz="Asia/Ho_Chi_Minh"):
    """
    Tính toán tỷ lệ lấp đầy bàn/phòng trong ngày (fact_resource_utilization).
    - Chuẩn hóa thời gian bắt đầu và kết thúc theo múi giờ tz (mặc định Asia/Ho_Chi_Minh).
    - Chia nhỏ phiên sử dụng qua đêm/qua ngày (cross-midnight split) theo nửa đêm giờ địa phương.
    - Chỉ tổng hợp các phiên hợp lệ đã hoàn thành (COMPLETED).
    - Tránh đếm trùng session_count và chặn trần occupancy_rate ở mức 100%.
    """
    if sessions_df.empty:
        logger.info("Không có dữ liệu phiên sử dụng để biến đổi.")
        return pd.DataFrame()

    df = sessions_df.copy()

    # Lọc các phiên đã hoàn tất COMPLETED (bỏ qua CANCELLED / ACTIVE)
    if "status" in df.columns:
        df = df[df["status"] == "COMPLETED"]
        if df.empty:
            logger.info("Không có phiên COMPLETED nào để tổng hợp utilization.")
            return pd.DataFrame()

    # Xử lý từng phiên: tách lát cắt theo ngày (cross-midnight handling)
    slices = []
    for _, row in df.iterrows():
        start_raw = row["start_time"]
        if pd.isna(start_raw):
            continue

        start_ts = pd.to_datetime(start_raw)
        if tz:
            if start_ts.tzinfo is None:
                start_ts = start_ts.tz_localize("UTC").tz_convert(tz)
            else:
                start_ts = start_ts.tz_convert(tz)

        if "end_time" in row and pd.notna(row["end_time"]):
            end_ts = pd.to_datetime(row["end_time"])
            if tz:
                if end_ts.tzinfo is None:
                    end_ts = end_ts.tz_localize("UTC").tz_convert(tz)
                else:
                    end_ts = end_ts.tz_convert(tz)
        else:
            dur = float(row.get("duration_minutes", 0))
            end_ts = start_ts + pd.Timedelta(minutes=dur)

        if end_ts <= start_ts:
            continue

        session_id = row.get("session_id", row.get("id"))
        tenant_id = row["tenant_id"]
        branch_id = row["branch_id"]
        resource_id = row["resource_id"]

        cur = start_ts
        while cur < end_ts:
            next_midnight = cur.normalize() + pd.Timedelta(days=1)
            slice_end = min(end_ts, next_midnight)
            slice_minutes = (slice_end - cur).total_seconds() / 60.0
            date_key = int(cur.strftime("%Y%m%d"))

            slices.append({
                "tenant_id": tenant_id,
                "branch_id": branch_id,
                "resource_id": resource_id,
                "session_id": session_id,
                "date_key": date_key,
                "occupied_minutes": slice_minutes
            })
            cur = slice_end

    if not slices:
        return pd.DataFrame()

    slices_df = pd.DataFrame(slices)
    grouped = slices_df.groupby(["tenant_id", "branch_id", "resource_id", "date_key"])
    results = []

    for (tenant_id, branch_id, resource_id, date_key), group in grouped:
        total_minutes = group["occupied_minutes"].sum()
        occupied_hours = round(total_minutes / 60.0, 2)
        session_count = group["session_id"].nunique() if group["session_id"].notna().any() else len(group)

        # Tính tỷ lệ phần trăm lấp đầy
        if available_hours_per_day > 0:
            occupancy_rate = round((occupied_hours / available_hours_per_day) * 100.0, 2)
            occupancy_rate = max(0.0, min(100.0, occupancy_rate))
        else:
            occupancy_rate = 0.0

        results.append({
            "date_key": int(date_key),
            "tenant_id": tenant_id,
            "branch_id": branch_id,
            "resource_id": resource_id,
            "total_available_hours": float(available_hours_per_day),
            "total_occupied_hours": float(occupied_hours),
            "occupancy_rate_percentage": float(occupancy_rate),
            "session_count": int(session_count),
            "updated_at": datetime.now()
        })

    util_fact_df = pd.DataFrame(results)
    logger.info("Đã biến đổi %d bản ghi fact_resource_utilization", len(util_fact_df))
    return util_fact_df

def transform_product_sales(order_items_df, orders_df, tz="Asia/Ho_Chi_Minh"):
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

    # Dùng ngày tạo đơn hàng (order_created_at) làm date_key theo múi giờ tz
    order_created_at = pd.to_datetime(merged["order_created_at"])
    if tz:
        if order_created_at.dt.tz is None:
            order_created_at = order_created_at.dt.tz_localize("UTC").dt.tz_convert(tz)
        else:
            order_created_at = order_created_at.dt.tz_convert(tz)
    merged["date_key"] = order_created_at.dt.strftime("%Y%m%d").astype(int)
    merged["quantity"] = pd.to_numeric(merged["quantity"], errors="coerce").fillna(0)
    merged["total_price"] = pd.to_numeric(merged["total_price"], errors="coerce").fillna(0.0)

    grouped = merged.groupby(["branch_id", "catalog_item_id", "date_key"])
    results = []

    for (branch_id, catalog_item_id, date_key), group in grouped:
        tenant_id = group["tenant_id"].iloc[0]
        qty_sold = int(group["quantity"].sum())
        total_sales = round(float(group["total_price"].sum()), 2)

        results.append({
            "date_key": int(date_key),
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
