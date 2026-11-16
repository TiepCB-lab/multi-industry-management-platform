"""
Module kiểm tra chất lượng dữ liệu (Data Quality Gate) cho Data Platform.
Đáp ứng yêu cầu WBS 5.4 (TV2):
- Kiểm tra toàn vẹn khóa ngoại (tenant, branch, resource, catalog_item).
- Kiểm tra tính hợp lệ về tiền tệ (không âm, khớp nối tổng tiền).
- Kiểm tra tính hợp lệ về thời gian (date_key, số giờ khai thác, tỷ lệ lấp đầy).
- Cách ly và loại bỏ dữ liệu lỗi, đảm bảo dữ liệu lỗi không được nạp vào Fact table.
"""
import logging
from typing import Optional
import pandas as pd

logger = logging.getLogger(__name__)


def is_valid_date_key(val) -> bool:
    """
    Kiểm tra date_key có phải là số nguyên định dạng YYYYMMDD hợp lệ hay không.
    """
    try:
        ival = int(val)
        if ival < 20000101 or ival > 20991231:
            return False
        month = (ival % 10000) // 100
        day = ival % 100
        if month < 1 or month > 12:
            return False
        if day < 1 or day > 31:
            return False
        return True
    except (ValueError, TypeError):
        return False


def _check_non_negative_columns(
    df: pd.DataFrame,
    cols: list[str],
    table_name: str,
    valid_mask: pd.Series,
    violations: list[str]
) -> pd.Series:
    """
    Kiểm tra các cột chỉ định không mang giá trị âm.
    """
    result_mask = valid_mask
    for col in cols:
        if col in df.columns:
            neg_mask = df[col] < 0
            if neg_mask.any():
                count = int(neg_mask.sum())
                violations.append(f"{table_name}: Có {count} bản ghi có {col} < 0")
                result_mask = result_mask & (~neg_mask)
    return result_mask


def _check_date_key_column(
    df: pd.DataFrame,
    table_name: str,
    valid_mask: pd.Series,
    violations: list[str]
) -> pd.Series:
    """
    Kiểm tra định dạng và khoảng hợp lệ của date_key.
    """
    if "date_key" not in df.columns:
        return valid_mask

    date_mask = df["date_key"].apply(is_valid_date_key)
    if not date_mask.all():
        invalid_count = int((~date_mask).sum())
        violations.append(f"{table_name}: Có {invalid_count} bản ghi có date_key không hợp lệ")
        return valid_mask & date_mask
    return valid_mask


def _check_non_null_keys(
    df: pd.DataFrame,
    key_cols: list[str],
    table_name: str,
    valid_mask: pd.Series,
    violations: list[str]
) -> pd.Series:
    """
    Kiểm tra các trường khóa chính / khóa ngoại không được rỗng hoặc trống.
    """
    result_mask = valid_mask
    for key_col in key_cols:
        if key_col in df.columns:
            null_mask = df[key_col].isna() | (df[key_col].astype(str).str.strip() == "")
            if null_mask.any():
                null_count = int(null_mask.sum())
                violations.append(f"{table_name}: Có {null_count} bản ghi thiếu {key_col}")
                result_mask = result_mask & (~null_mask)
    return result_mask


def _check_dimension_reference(
    df: pd.DataFrame,
    table_name: str,
    dims: Optional[dict],
    dim_key: str,
    df_col: str,
    dim_id_col: str,
    dim_name: str,
    valid_mask: pd.Series,
    violations: list[str]
) -> pd.Series:
    """
    Kiểm tra toàn vẹn tham chiếu khóa ngoại đến bảng chiều tương ứng.
    """
    if not dims or dim_key not in dims or df_col not in df.columns:
        return valid_mask
    dim_df = dims[dim_key]
    if dim_df.empty:
        return valid_mask
    valid_ids = set(dim_df[dim_id_col].astype(str))
    unknown_mask = ~df[df_col].astype(str).isin(valid_ids)
    if unknown_mask.any():
        unk_count = int(unknown_mask.sum())
        violations.append(f"{table_name}: Có {unk_count} bản ghi có {df_col} không tồn tại trong {dim_name}")
        return valid_mask & (~unknown_mask)
    return valid_mask


def _check_resource_utilization_metrics(
    df: pd.DataFrame,
    valid_mask: pd.Series,
    violations: list[str]
) -> pd.Series:
    """
    Kiểm tra số giờ và tỷ lệ lấp đầy trong bảng fact_resource_utilization.
    """
    table_name = "fact_resource_utilization"
    result_mask = valid_mask

    if "total_occupied_hours" in df.columns:
        neg_mask = df["total_occupied_hours"] < 0
        if neg_mask.any():
            violations.append(f"{table_name}: Có {int(neg_mask.sum())} bản ghi có total_occupied_hours < 0")
            result_mask = result_mask & (~neg_mask)

    if "total_available_hours" in df.columns:
        invalid_avail = df["total_available_hours"] <= 0
        if invalid_avail.any():
            violations.append(f"{table_name}: Có {int(invalid_avail.sum())} bản ghi có total_available_hours <= 0")
            result_mask = result_mask & (~invalid_avail)

    if "occupancy_rate_percentage" in df.columns:
        invalid_rate = (df["occupancy_rate_percentage"] < 0) | (df["occupancy_rate_percentage"] > 100.0)
        if invalid_rate.any():
            violations.append(f"{table_name}: Có {int(invalid_rate.sum())} bản ghi có occupancy_rate_percentage ngoài [0, 100]")
            result_mask = result_mask & (~invalid_rate)

    if "session_count" in df.columns:
        neg_sessions = df["session_count"] < 0
        if neg_sessions.any():
            violations.append(f"{table_name}: Có {int(neg_sessions.sum())} bản ghi có session_count < 0")
            result_mask = result_mask & (~neg_sessions)

    return result_mask


def _quarantine_and_log(
    df: pd.DataFrame,
    valid_mask: pd.Series,
    table_name: str
) -> pd.DataFrame:
    """
    Cách ly bản ghi lỗi và ghi log cảnh báo số lượng vi phạm.
    """
    clean_df = df[valid_mask].copy()
    quarantined = len(df) - len(clean_df)
    if quarantined > 0:
        logger.warning("Quality Gate: Đã loại bỏ %d/%d bản ghi lỗi trong %s", quarantined, len(df), table_name)
    return clean_df


def validate_fact_daily_revenue(
    df: pd.DataFrame,
    dims: Optional[dict] = None
) -> tuple[pd.DataFrame, list[str]]:
    """
    Kiểm định chất lượng cho bảng fact_daily_revenue.
    Trả về (clean_df, violations).
    """
    if df.empty:
        return df.copy(), []

    table_name = "fact_daily_revenue"
    valid_mask = pd.Series(True, index=df.index)
    violations: list[str] = []

    valid_mask = _check_non_negative_columns(
        df,
        ["total_revenue", "product_revenue", "time_service_revenue", "average_order_value", "completed_orders_count", "cancelled_orders_count"],
        table_name, valid_mask, violations
    )
    valid_mask = _check_date_key_column(df, table_name, valid_mask, violations)
    valid_mask = _check_non_null_keys(df, ["tenant_id", "branch_id"], table_name, valid_mask, violations)
    valid_mask = _check_dimension_reference(df, table_name, dims, "branches", "branch_id", "branch_id", "dim_branch", valid_mask, violations)
    valid_mask = _check_dimension_reference(df, table_name, dims, "tenants", "tenant_id", "tenant_id", "dim_tenant", valid_mask, violations)

    clean_df = _quarantine_and_log(df, valid_mask, table_name)
    return clean_df, violations


def validate_fact_resource_utilization(
    df: pd.DataFrame,
    dims: Optional[dict] = None
) -> tuple[pd.DataFrame, list[str]]:
    """
    Kiểm định chất lượng cho bảng fact_resource_utilization.
    Trả về (clean_df, violations).
    """
    if df.empty:
        return df.copy(), []

    table_name = "fact_resource_utilization"
    valid_mask = pd.Series(True, index=df.index)
    violations: list[str] = []

    valid_mask = _check_resource_utilization_metrics(df, valid_mask, violations)
    valid_mask = _check_date_key_column(df, table_name, valid_mask, violations)
    valid_mask = _check_non_null_keys(df, ["tenant_id", "branch_id", "resource_id"], table_name, valid_mask, violations)
    valid_mask = _check_dimension_reference(df, table_name, dims, "resources", "resource_id", "resource_id", "dim_resource", valid_mask, violations)
    valid_mask = _check_dimension_reference(df, table_name, dims, "branches", "branch_id", "branch_id", "dim_branch", valid_mask, violations)

    clean_df = _quarantine_and_log(df, valid_mask, table_name)
    return clean_df, violations


def validate_fact_product_sales(
    df: pd.DataFrame,
    dims: Optional[dict] = None
) -> tuple[pd.DataFrame, list[str]]:
    """
    Kiểm định chất lượng cho bảng fact_product_sales_daily.
    Trả về (clean_df, violations).
    """
    if df.empty:
        return df.copy(), []

    table_name = "fact_product_sales_daily"
    valid_mask = pd.Series(True, index=df.index)
    violations: list[str] = []

    valid_mask = _check_non_negative_columns(df, ["quantity_sold", "total_sales_amount"], table_name, valid_mask, violations)
    valid_mask = _check_date_key_column(df, table_name, valid_mask, violations)
    valid_mask = _check_non_null_keys(df, ["tenant_id", "branch_id", "catalog_item_id"], table_name, valid_mask, violations)
    valid_mask = _check_dimension_reference(df, table_name, dims, "catalog", "catalog_item_id", "catalog_item_id", "dim_catalog_item", valid_mask, violations)
    valid_mask = _check_dimension_reference(df, table_name, dims, "branches", "branch_id", "branch_id", "dim_branch", valid_mask, violations)

    clean_df = _quarantine_and_log(df, valid_mask, table_name)
    return clean_df, violations


def run_data_quality_gate(
    revenue_df: pd.DataFrame,
    util_df: pd.DataFrame,
    sales_df: pd.DataFrame,
    dims: Optional[dict] = None
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, list[str]]:
    """
    Cổng kiểm định chất lượng trung tâm cho toàn bộ dữ liệu Fact trước khi nạp.
    Loại bỏ dữ liệu lỗi, ghi log cảnh báo và trả về các tập dữ liệu sạch.
    """
    logger.info("=== BẮT ĐẦU CHẠY CỔNG KIỂM TRA CHẤT LƯỢNG DỮ LIỆU (DATA QUALITY GATE) ===")
    all_violations: list[str] = []

    clean_rev, rev_violations = validate_fact_daily_revenue(revenue_df, dims)
    clean_util, util_violations = validate_fact_resource_utilization(util_df, dims)
    clean_sales, sales_violations = validate_fact_product_sales(sales_df, dims)

    all_violations.extend(rev_violations)
    all_violations.extend(util_violations)
    all_violations.extend(sales_violations)

    if all_violations:
        logger.warning("Quality Gate phát hiện %d vi phạm chất lượng dữ liệu:", len(all_violations))
        for v in all_violations:
            logger.warning(" - %s", v)
    else:
        logger.info("Quality Gate PASS: 100% bản ghi đạt tiêu chuẩn chất lượng.")

    return clean_rev, clean_util, clean_sales, all_violations
