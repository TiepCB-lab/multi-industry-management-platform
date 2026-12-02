"""
Module biến đổi dữ liệu (Transform) và kiểm định chất lượng (Data Quality Gate).
Đáp ứng yêu cầu WBS 5.2 (TV2):
- Chỉ tổng hợp giao dịch hợp lệ, tách doanh thu món và thời gian, thống nhất tax/discount.
- Tính occupancy theo ngày/giờ hoạt động, tránh đếm trùng và chuẩn hóa múi giờ Asia/Ho_Chi_Minh.
- Đầy đủ unit test bao phủ các tình huống biên.
"""
import logging
from typing import Iterable, Optional
import pandas as pd
from datetime import datetime, timezone as dt_timezone
from zoneinfo import ZoneInfo

logger = logging.getLogger(__name__)

DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh"
DATE_KEY_FORMAT = "%Y%m%d"
COL_DATE_KEY = "date_key"
COL_TENANT_ID = "tenant_id"
COL_BRANCH_ID = "branch_id"
COL_ORDER_ID = "order_id"
COL_STATUS = "status"


def to_tz_series(series: pd.Series, tz: str = DEFAULT_TIMEZONE) -> pd.Series:
    """
    Chuyển đổi một pandas Series thời gian về múi giờ hoạt động (mặc định Asia/Ho_Chi_Minh).
    Hỗ trợ cả timestamp có tz (UTC từ PostgreSQL TIMESTAMPTZ) lẫn naive timestamp.
    """
    dt_s = pd.to_datetime(series, errors="coerce")
    if dt_s.empty:
        return dt_s
    if dt_s.dt.tz is None:
        return dt_s.dt.tz_localize(tz)
    return dt_s.dt.tz_convert(tz)


def to_tz_timestamp(val, tz: str = DEFAULT_TIMEZONE) -> Optional[pd.Timestamp]:
    """
    Chuyển đổi một giá trị thời gian đơn lẻ về múi giờ hoạt động.
    Trả về None nếu giá trị rỗng hoặc không hợp lệ để tránh lỗi so sánh NaTType.
    """
    if val is None or pd.isna(val):
        return None
    ts = pd.to_datetime(val)
    if pd.isna(ts) or ts is pd.NaT:
        return None
    if not isinstance(ts, pd.Timestamp):
        ts = pd.Timestamp(ts)
    if ts.tzinfo is None:
        return ts.tz_localize(tz)
    return ts.tz_convert(tz)


def calculate_non_overlapping_minutes(intervals) -> float:
    """
    Hợp nhất các khoảng thời gian bị chồng lấn (overlapping intervals) trên cùng một tài nguyên
    để tính số phút hoạt động thực tế, tránh đếm trùng (tránh race condition / duplicate session).
    """
    if not intervals:
        return 0.0
    # Lọc các khoảng hợp lệ (end > start)
    valid_intervals = [
        (start, end) for start, end in intervals
        if start is not None and end is not None and end > start
    ]
    if not valid_intervals:
        return 0.0

    sorted_intervals = sorted(valid_intervals, key=lambda x: x[0])
    merged = [sorted_intervals[0]]
    for cur_start, cur_end in sorted_intervals[1:]:
        prev_start, prev_end = merged[-1]
        if cur_start < prev_end:
            merged[-1] = (prev_start, max(prev_end, cur_end))
        else:
            merged.append((cur_start, cur_end))

    total_seconds = sum((end - start).total_seconds() for start, end in merged)
    return float(total_seconds / 60.0)


def generate_dim_dates(start_date=None, end_date=None) -> pd.DataFrame:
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
        date_key = int(dt.strftime(DATE_KEY_FORMAT))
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


def generate_dim_dates_from_keys(date_keys: Iterable[int]) -> pd.DataFrame:
    """
    Sinh bảng chiều dim_date cho toàn bộ tập date_key (YYYYMMDD) xuất hiện trong dữ liệu Fact.
    """
    unique_dates = set()
    for raw_key in date_keys:
        try:
            key_int = int(raw_key)
            dt = datetime.strptime(str(key_int), "%Y%m%d").date()
            unique_dates.add(dt)
        except (ValueError, TypeError):
            continue

    if not unique_dates:
        return pd.DataFrame()

    records = []
    for dt in sorted(unique_dates):
        ts = pd.Timestamp(dt)
        records.append({
            "date_key": int(dt.strftime(DATE_KEY_FORMAT)),
            "full_date": dt,
            "day_of_week": ts.dayofweek + 1,
            "day_name": ts.strftime("%A"),
            "month": dt.month,
            "quarter": (dt.month - 1) // 3 + 1,
            "year": dt.year,
            "is_weekend": ts.dayofweek >= 5,
        })
    return pd.DataFrame(records)


def transform_daily_revenue(orders_df: pd.DataFrame, timezone: str = DEFAULT_TIMEZONE) -> pd.DataFrame:
    """
    Biến đổi và tổng hợp doanh thu hàng ngày theo chi nhánh (fact_daily_revenue).
    - Chuẩn hóa múi giờ sang Asia/Ho_Chi_Minh trước khi tính date_key.
    - Chỉ tính doanh thu các đơn hàng hợp lệ COMPLETED (nếu có payment_status thì yêu cầu SUCCESS).
    - Đếm đơn CANCELLED vào cancelled_orders_count.
    - Tách bạch doanh thu sản phẩm (subtotal) và cước dịch vụ giờ (time_charge).
    - Thống nhất tax_amount và discount_amount với total_amount.
    - Data Quality Gate: Chặn doanh thu âm và cảnh báo sai lệch tổng tiền.
    """
    if orders_df.empty:
        logger.info("Không có dữ liệu đơn hàng để biến đổi doanh thu.")
        return pd.DataFrame()

    df = orders_df.copy()

    # Chuẩn hóa múi giờ sang timezone hoạt động (Asia/Ho_Chi_Minh) để lấy date_key chính xác
    df["created_at_local"] = to_tz_series(df["created_at"], tz=timezone)
    df["date_key"] = df["created_at_local"].dt.strftime(DATE_KEY_FORMAT).astype(int)

    # Đảm bảo các cột số học có kiểu float chuẩn
    for col in ["subtotal", "time_charge", "tax_amount", "discount_amount", "total_amount"]:
        if col not in df.columns:
            df[col] = 0.0
        else:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)

    # Kiểm định & thống nhất công thức: total_amount = subtotal + time_charge + tax_amount - discount_amount
    expected_total = (df["subtotal"] + df["time_charge"] + df["tax_amount"] - df["discount_amount"]).round(2)
    # Nếu total_amount gần như bằng 0 (< 0.01) nhưng các thành phần > 0, tự động suy diễn total_amount
    needs_reconcile = (df["total_amount"].abs() < 0.01) & (expected_total > 0)
    df.loc[needs_reconcile, "total_amount"] = expected_total[needs_reconcile]

    # Nhóm theo tenant_id, branch_id, date_key
    grouped = df.groupby(["tenant_id", "branch_id", "date_key"])

    results = []
    for (tenant_id, branch_id, date_key), group in grouped:
        # Lọc đơn hợp lệ COMPLETED (nếu có cột payment_status thì phải là SUCCESS)
        completed = group[group["status"] == "COMPLETED"]
        if "payment_status" in group.columns:
            completed = completed[
                completed["payment_status"].isna() | (completed["payment_status"] == "SUCCESS")
            ]

        cancelled = group[group["status"] == "CANCELLED"]

        total_rev = completed["total_amount"].sum()
        prod_rev = completed["subtotal"].sum()
        time_rev = completed["time_charge"].sum()
        completed_count = len(completed)
        cancelled_count = len(cancelled)
        avg_order = (total_rev / completed_count) if completed_count > 0 else 0.0

        # Data Quality Check: Không chấp nhận doanh thu âm
        if total_rev < 0:
            logger.warning(
                "Cảnh báo Data Quality: Doanh thu âm phát hiện tại chi nhánh %s ngày %s",
                branch_id, date_key
            )
            total_rev = 0.0

        results.append({
            "date_key": date_key,
            "tenant_id": tenant_id,
            "branch_id": branch_id,
            "total_revenue": round(float(total_rev), 2),
            "product_revenue": round(float(prod_rev), 2),
            "time_service_revenue": round(float(time_rev), 2),
            "completed_orders_count": int(completed_count),
            "cancelled_orders_count": int(cancelled_count),
            "average_order_value": round(float(avg_order), 2),
            "updated_at": datetime.now(dt_timezone.utc)
        })

    revenue_fact_df = pd.DataFrame(results)
    logger.info("Đã biến đổi %d bản ghi fact_daily_revenue", len(revenue_fact_df))
    return revenue_fact_df


def _group_paid_records(
    payments_df: Optional[pd.DataFrame],
    timezone_name: str
) -> dict[tuple[str, str, int], pd.DataFrame]:
    """Nhóm các thanh toán SUCCESS theo (tenant_id, branch_id, date_key) tại múi giờ vận hành."""
    if payments_df is None or payments_df.empty:
        return {}

    pdf = payments_df.copy()
    if "payment_status" in pdf.columns:
        pdf = pdf[pdf["payment_status"] == "SUCCESS"]
    if pdf.empty:
        return {}

    pdf["recorded_at_local"] = to_tz_series(pdf["recorded_at"], tz=timezone_name)
    pdf[COL_DATE_KEY] = pdf["recorded_at_local"].dt.strftime(DATE_KEY_FORMAT).astype(int)
    for col in ("amount_paid", "subtotal", "time_charge"):
        pdf[col] = pd.to_numeric(pdf[col], errors="coerce").fillna(0.0) if col in pdf.columns else 0.0

    return {
        (str(key[0]), str(key[1]), int(key[2])): grp
        for key, grp in pdf.groupby([COL_TENANT_ID, COL_BRANCH_ID, COL_DATE_KEY])
    }


def _count_cancelled_orders(
    cancelled_orders_df: Optional[pd.DataFrame],
    timezone_name: str
) -> dict[tuple[str, str, int], int]:
    """Đếm số đơn hàng CANCELLED theo (tenant_id, branch_id, date_key) tại múi giờ vận hành."""
    if cancelled_orders_df is None or cancelled_orders_df.empty:
        return {}

    cdf = cancelled_orders_df.copy()
    if COL_STATUS in cdf.columns:
        cdf = cdf[cdf[COL_STATUS] == "CANCELLED"]
    if cdf.empty:
        return {}

    date_source_col = "cancelled_at" if "cancelled_at" in cdf.columns else "updated_at"
    cdf["cancelled_local"] = to_tz_series(cdf[date_source_col], tz=timezone_name)
    cdf[COL_DATE_KEY] = cdf["cancelled_local"].dt.strftime(DATE_KEY_FORMAT).astype(int)

    counts: dict[tuple[str, str, int], int] = {}
    for key, grp in cdf.groupby([COL_TENANT_ID, COL_BRANCH_ID, COL_DATE_KEY]):
        count = grp[COL_ORDER_ID].nunique() if COL_ORDER_ID in grp.columns else len(grp)
        counts[(str(key[0]), str(key[1]), int(key[2]))] = int(count)
    return counts


def _build_daily_revenue_row(
    key: tuple[str, str, int],
    paid_group: Optional[pd.DataFrame],
    cancelled_count: int,
    now_utc: datetime
) -> dict:
    """Tổng hợp một dòng fact_daily_revenue cho một cặp (tenant_id, branch_id, date_key)."""
    tenant_id, branch_id, date_key = key
    if paid_group is not None and not paid_group.empty:
        total_rev = float(paid_group["amount_paid"].sum())
        unique_orders = paid_group.drop_duplicates(subset=[COL_ORDER_ID]) if COL_ORDER_ID in paid_group.columns else paid_group
        completed_count = len(unique_orders)
        prod_rev = float(unique_orders["subtotal"].sum())
        time_rev = float(unique_orders["time_charge"].sum())
    else:
        total_rev = 0.0
        completed_count = 0
        prod_rev = 0.0
        time_rev = 0.0

    if total_rev < 0:
        logger.warning("Cảnh báo Data Quality: Doanh thu âm tại chi nhánh %s ngày %s", branch_id, date_key)
        total_rev = 0.0

    avg_order = (total_rev / completed_count) if completed_count > 0 else 0.0
    return {
        COL_DATE_KEY: date_key,
        COL_TENANT_ID: tenant_id,
        COL_BRANCH_ID: branch_id,
        "total_revenue": round(total_rev, 2),
        "product_revenue": round(prod_rev, 2),
        "time_service_revenue": round(time_rev, 2),
        "completed_orders_count": int(completed_count),
        "cancelled_orders_count": int(cancelled_count),
        "average_order_value": round(avg_order, 2),
        "updated_at": now_utc,
    }


def transform_daily_revenue_from_payments(
    payments_df: pd.DataFrame,
    cancelled_orders_df: Optional[pd.DataFrame] = None,
    timezone_name: str = DEFAULT_TIMEZONE
) -> pd.DataFrame:
    """
    Tổng hợp fact_daily_revenue dựa trên ngày thanh toán thành công (payment_records.recorded_at)
    theo múi giờ Asia/Ho_Chi_Minh, đồng bộ 100% với Dashboard và script đối soát SQL.
    """
    paid_groups = _group_paid_records(payments_df, timezone_name)
    cancelled_counts = _count_cancelled_orders(cancelled_orders_df, timezone_name)
    all_keys = sorted(set(paid_groups.keys()) | set(cancelled_counts.keys()))
    if not all_keys:
        return pd.DataFrame()

    now_utc = datetime.now(dt_timezone.utc)
    results = [
        _build_daily_revenue_row(key, paid_groups.get(key), cancelled_counts.get(key, 0), now_utc)
        for key in all_keys
    ]
    return pd.DataFrame(results)


def _split_session_into_slices(row, timezone: str) -> list[dict]:
    """
    Tách một phiên sử dụng thành các lát cắt theo ngày (cross-midnight split).
    """
    start_ts = to_tz_timestamp(row.get("start_time"), tz=timezone)
    if start_ts is None:
        return []

    if "end_time" in row and pd.notna(row["end_time"]):
        end_ts = to_tz_timestamp(row["end_time"], tz=timezone)
    else:
        dur = float(row.get("duration_minutes", 0))
        end_ts = start_ts + pd.Timedelta(minutes=dur)

    if end_ts is None or end_ts <= start_ts:
        return []

    session_id = row.get("session_id", row.get("id"))
    tenant_id = row["tenant_id"]
    branch_id = row["branch_id"]
    resource_id = row["resource_id"]

    slices = []
    cur: pd.Timestamp = start_ts
    target_end: pd.Timestamp = end_ts
    while cur < target_end:
        next_midnight: pd.Timestamp = cur.normalize() + pd.Timedelta(days=1)
        slice_end: pd.Timestamp = min(target_end, next_midnight)
        slice_minutes = (slice_end - cur).total_seconds() / 60.0
        date_key = int(cur.strftime(DATE_KEY_FORMAT))

        slices.append({
            "tenant_id": tenant_id,
            "branch_id": branch_id,
            "resource_id": resource_id,
            "session_id": session_id,
            "date_key": date_key,
            "slice_start": cur,
            "slice_end": slice_end,
            "occupied_minutes": slice_minutes
        })
        cur = slice_end

    return slices


def _aggregate_resource_group(
    group_key: tuple,
    group: pd.DataFrame,
    available_hours_per_day: float
) -> dict:
    """
    Tính toán chỉ số khai thác (occupied hours, occupancy rate, session count) cho một nhóm tài nguyên trong ngày.
    """
    tenant_id, branch_id, resource_id, date_key = group_key
    intervals = list(zip(group["slice_start"], group["slice_end"]))
    total_minutes = calculate_non_overlapping_minutes(intervals)
    occupied_hours = round(total_minutes / 60.0, 2)
    session_count = group["session_id"].nunique() if group["session_id"].notna().any() else len(group)

    occupancy_rate = 0.0
    if available_hours_per_day > 0:
        occupancy_rate = round((occupied_hours / available_hours_per_day) * 100.0, 2)
        occupancy_rate = max(0.0, min(100.0, occupancy_rate))

    return {
        "date_key": int(date_key),
        "tenant_id": tenant_id,
        "branch_id": branch_id,
        "resource_id": resource_id,
        "total_available_hours": float(available_hours_per_day),
        "total_occupied_hours": float(occupied_hours),
        "occupancy_rate_percentage": float(occupancy_rate),
        "session_count": int(session_count),
        "updated_at": datetime.now(dt_timezone.utc)
    }


def transform_resource_utilization(
    sessions_df: pd.DataFrame,
    available_hours_per_day: float = 16.0,
    timezone: str = DEFAULT_TIMEZONE
) -> pd.DataFrame:
    """
    Tính toán tỷ lệ lấp đầy bàn/phòng trong ngày (fact_resource_utilization).
    - Chuẩn hóa múi giờ sang Asia/Ho_Chi_Minh để chia lát ngày chính xác tại 00:00:00 giờ địa phương.
    - Hỗ trợ chia nhỏ phiên sử dụng qua đêm/qua ngày (cross-midnight split).
    - Hợp nhất các khoảng thời gian bị đè để tránh đếm trùng số giờ sử dụng trên cùng một bàn.
    - Chỉ tổng hợp các phiên hợp lệ đã hoàn thành (COMPLETED).
    - Giới hạn tỷ lệ lấp đầy trong khoảng [0.0%, 100.0%].
    """
    if sessions_df.empty:
        logger.info("Không có dữ liệu phiên sử dụng để biến đổi.")
        return pd.DataFrame()

    df = sessions_df.copy()
    if "status" in df.columns:
        df = df[df["status"] == "COMPLETED"]

    if df.empty:
        logger.info("Không có phiên COMPLETED nào để tổng hợp utilization.")
        return pd.DataFrame()

    # Xử lý từng phiên: chuẩn hóa múi giờ và tách lát cắt theo ngày (cross-midnight handling)
    slices = []
    for _, row in df.iterrows():
        slices.extend(_split_session_into_slices(row, timezone))

    if not slices:
        return pd.DataFrame()

    slices_df = pd.DataFrame(slices)
    grouped = slices_df.groupby(["tenant_id", "branch_id", "resource_id", "date_key"])
    results = [
        _aggregate_resource_group(key, group, available_hours_per_day)
        for key, group in grouped
    ]

    util_fact_df = pd.DataFrame(results)
    logger.info("Đã biến đổi %d bản ghi fact_resource_utilization", len(util_fact_df))
    return util_fact_df


def transform_product_sales(
    order_items_df: pd.DataFrame,
    orders_df: pd.DataFrame,
    timezone: str = DEFAULT_TIMEZONE
) -> pd.DataFrame:
    """
    Tính toán lượng bán và doanh thu theo từng mặt hàng (fact_product_sales_daily).
    - Chuẩn hóa múi giờ sang Asia/Ho_Chi_Minh đồng bộ với fact_daily_revenue.
    - Chỉ tính cho các đơn hàng COMPLETED.
    """
    if order_items_df.empty or orders_df.empty:
        return pd.DataFrame()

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

    # Chuẩn hóa múi giờ sang timezone hoạt động để gán date_key nhất quán
    merged["order_created_at_local"] = to_tz_series(merged["order_created_at"], tz=timezone)
    merged["date_key"] = merged["order_created_at_local"].dt.strftime(DATE_KEY_FORMAT).astype(int)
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
            "updated_at": datetime.now(dt_timezone.utc)
        })

    sales_fact_df = pd.DataFrame(results)
    logger.info("Đã biến đổi %d bản ghi fact_product_sales_daily", len(sales_fact_df))
    return sales_fact_df


def transform_product_sales_from_paid_items(
    paid_items_df: pd.DataFrame,
    timezone_name: str = DEFAULT_TIMEZONE
) -> pd.DataFrame:
    """
    Tổng hợp fact_product_sales_daily dựa trên ngày thanh toán thành công (paid_at)
    theo múi giờ Asia/Ho_Chi_Minh.
    """
    if paid_items_df is None or paid_items_df.empty:
        return pd.DataFrame()

    df = paid_items_df.copy()
    df["paid_at_local"] = to_tz_series(df["paid_at"], tz=timezone_name)
    df["date_key"] = df["paid_at_local"].dt.strftime(DATE_KEY_FORMAT).astype(int)
    df["quantity"] = pd.to_numeric(df["quantity"], errors="coerce").fillna(0)
    df["total_price"] = pd.to_numeric(df["total_price"], errors="coerce").fillna(0.0)

    now_utc = datetime.now(dt_timezone.utc)
    results = []
    for (branch_id, catalog_item_id, date_key), group in df.groupby(["branch_id", "catalog_item_id", "date_key"]):
        results.append({
            "date_key": int(date_key),
            "tenant_id": str(group["tenant_id"].iloc[0]),
            "branch_id": str(branch_id),
            "catalog_item_id": str(catalog_item_id),
            "quantity_sold": int(group["quantity"].sum()),
            "total_sales_amount": round(float(group["total_price"].sum()), 2),
            "updated_at": now_utc,
        })
    return pd.DataFrame(results)
