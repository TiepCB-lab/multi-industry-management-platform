"""
Module trích xuất dữ liệu tăng dần (Incremental Extract) từ schema public (OLTP).
Đáp ứng yêu cầu WBS 5.4 (TV2):
- Triển khai watermark (last_extracted_time) và cutoff (current_cutoff).
- Hỗ trợ cửa sổ chạy lại (replay window) để xử lý các bản ghi cập nhật muộn.
- Bắt lỗi kết nối và đảm bảo hợp đồng nguồn dữ liệu chuẩn.
"""
import logging
from typing import Optional
from datetime import datetime, date, timezone, timedelta
import pandas as pd
try:
    from sqlalchemy import text  # type: ignore
    from sqlalchemy.exc import SQLAlchemyError  # type: ignore
except ImportError:
    class SQLAlchemyError(Exception):
        """Fallback exception khi môi trường chưa cài đặt sqlalchemy."""
        pass

    def text(query: str):
        """Fallback hàm text query."""
        return query

logger = logging.getLogger(__name__)

DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh"
PARAM_START_TIME = "start_time"
PARAM_CUTOFF_TIME = "cutoff_time"


def compute_extraction_window(
    last_extracted_time: datetime,
    current_cutoff: Optional[datetime] = None,
    replay_window_minutes: int = 0
) -> tuple[datetime, datetime]:
    """
    Tính toán cửa sổ trích xuất (start_time, cutoff_time) dựa trên watermark và replay window.
    """
    if current_cutoff is None:
        current_cutoff = datetime.now(timezone.utc)

    # Đảm bảo timezone-aware UTC
    if last_extracted_time.tzinfo is None:
        last_extracted_time = last_extracted_time.replace(tzinfo=timezone.utc)
    if current_cutoff.tzinfo is None:
        current_cutoff = current_cutoff.replace(tzinfo=timezone.utc)

    start_time = last_extracted_time
    if replay_window_minutes > 0:
        start_time = start_time - timedelta(minutes=replay_window_minutes)

    if start_time > current_cutoff:
        start_time = current_cutoff

    return start_time, current_cutoff


def extract_incremental_orders(
    engine,
    last_extracted_time: datetime,
    current_cutoff: Optional[datetime] = None,
    replay_window_minutes: int = 0
) -> pd.DataFrame:
    """
    Trích xuất danh sách đơn hàng đã cập nhật từ public.orders trong cửa sổ [start_time, cutoff_time).
    """
    start_time, cutoff_time = compute_extraction_window(
        last_extracted_time, current_cutoff, replay_window_minutes
    )
    logger.info("Đang trích xuất orders: [%s -> %s) (replay_window=%dm)", start_time, cutoff_time, replay_window_minutes)

    query = text("""
        SELECT 
            o.id AS order_id,
            o.tenant_id,
            o.branch_id,
            o.resource_id,
            o.session_id,
            o.order_number,
            o.status,
            o.subtotal,
            o.time_charge,
            o.tax_amount,
            o.discount_amount,
            o.total_amount,
            o.created_at,
            o.updated_at
        FROM public.orders o
        WHERE o.updated_at >= :start_time AND o.updated_at < :cutoff_time
    """)

    try:
        with engine.connect() as conn:
            orders_df = pd.read_sql_query(
                query, conn,
                params={PARAM_START_TIME: start_time, PARAM_CUTOFF_TIME: cutoff_time}
            )
        logger.info("Đã trích xuất %d đơn hàng", len(orders_df))
        return orders_df
    except SQLAlchemyError as ex:
        logger.exception("Lỗi khi trích xuất orders từ CSDL: %s", ex)
        raise


def extract_order_items(engine, order_ids: list) -> pd.DataFrame:
    """
    Trích xuất danh sách chi tiết các món trong đơn hàng theo danh sách order_ids.
    """
    if not order_ids:
        return pd.DataFrame()

    query = text("""
        SELECT 
            oi.id AS order_item_id,
            oi.order_id,
            oi.catalog_item_id,
            oi.item_code_snapshot,
            oi.item_name_snapshot,
            oi.unit_price_snapshot,
            oi.quantity,
            oi.total_price,
            oi.created_at
        FROM public.order_items oi
        WHERE oi.order_id IN :order_ids
    """)

    try:
        with engine.connect() as conn:
            items_df = pd.read_sql_query(
                query, conn,
                params={"order_ids": tuple(order_ids)}
            )
        logger.info("Đã trích xuất %d chi tiết món ăn/nước uống", len(items_df))
        return items_df
    except SQLAlchemyError as ex:
        logger.exception("Lỗi khi trích xuất order_items từ CSDL: %s", ex)
        raise


def extract_incremental_sessions(
    engine,
    last_extracted_time: datetime,
    current_cutoff: Optional[datetime] = None,
    replay_window_minutes: int = 0
) -> pd.DataFrame:
    """
    Trích xuất danh sách phiên sử dụng từ public.sessions trong cửa sổ [start_time, cutoff_time).
    """
    start_time, cutoff_time = compute_extraction_window(
        last_extracted_time, current_cutoff, replay_window_minutes
    )
    logger.info("Đang trích xuất sessions: [%s -> %s) (replay_window=%dm)", start_time, cutoff_time, replay_window_minutes)

    query = text("""
        SELECT 
            s.id AS session_id,
            s.tenant_id,
            s.branch_id,
            s.resource_id,
            s.order_id,
            s.pricing_policy_id,
            s.start_time,
            s.end_time,
            s.duration_minutes,
            s.time_charge,
            s.status,
            s.created_at,
            s.updated_at
        FROM public.sessions s
        WHERE s.updated_at >= :start_time AND s.updated_at < :cutoff_time
    """)

    try:
        with engine.connect() as conn:
            sessions_df = pd.read_sql_query(
                query, conn,
                params={PARAM_START_TIME: start_time, PARAM_CUTOFF_TIME: cutoff_time}
            )
        logger.info("Đã trích xuất %d phiên sử dụng", len(sessions_df))
        return sessions_df
    except SQLAlchemyError as ex:
        logger.exception("Lỗi khi trích xuất sessions từ CSDL: %s", ex)
        raise


def extract_dimension_sources(engine) -> dict[str, pd.DataFrame]:
    """
    Trích xuất dữ liệu nguồn cho các bảng chiều: tenant, branch, resource, catalog_item.
    """
    logger.info("Trích xuất dữ liệu nguồn cho các bảng chiều (Dimensions)...")
    try:
        with engine.connect() as conn:
            tenants = pd.read_sql_query(
                text(
                    "SELECT id AS tenant_id, name AS tenant_name, industry_type, "
                    "(status = 'ACTIVE') AS is_active FROM public.tenants WHERE NOT is_system"
                ),
                conn
            )
            branches = pd.read_sql_query(
                text(
                    "SELECT id AS branch_id, tenant_id, name AS branch_name, "
                    "CAST(NULL AS VARCHAR(100)) AS city, is_active FROM public.branches"
                ),
                conn
            )
            resources = pd.read_sql_query(
                text("SELECT id AS resource_id, tenant_id, branch_id, name AS resource_name, resource_type, capacity FROM public.operational_resources"),
                conn
            )
            catalog = pd.read_sql_query(
                text("SELECT id AS catalog_item_id, tenant_id, code AS item_code, name AS item_name, unit FROM public.catalog_items"),
                conn
            )
        return {
            "tenants": tenants,
            "branches": branches,
            "resources": resources,
            "catalog": catalog
        }
    except SQLAlchemyError as ex:
        logger.exception("Lỗi khi trích xuất dimension sources: %s", ex)
        raise


def extract_affected_revenue_groups(
    engine,
    start_time: datetime,
    cutoff_time: datetime,
    tz_name: str = DEFAULT_TIMEZONE
) -> list[tuple[str, str, date]]:
    """
    Tìm tất cả nhóm (tenant_id, branch_id, business_date) có thay đổi về thanh toán SUCCESS
    hoặc đơn hàng CANCELLED trong cửa sổ [start_time, cutoff_time).
    Ngày nghiệp vụ của doanh thu được xác định theo payment_records.recorded_at tại múi giờ vận hành.
    """
    query = text("""
        SELECT DISTINCT tenant_id, branch_id, business_date
        FROM (
            SELECT p.tenant_id,
                   o.branch_id,
                   (p.recorded_at AT TIME ZONE :tz)::date AS business_date
            FROM public.payment_records p
            JOIN public.orders o ON o.id = p.order_id AND o.tenant_id = p.tenant_id
            WHERE (p.recorded_at >= :start_time AND p.recorded_at < :cutoff_time)
               OR (o.updated_at >= :start_time AND o.updated_at < :cutoff_time AND p.recorded_at < :cutoff_time)
            UNION
            SELECT o.tenant_id,
                   o.branch_id,
                   (COALESCE(o.updated_at, o.created_at) AT TIME ZONE :tz)::date AS business_date
            FROM public.orders o
            WHERE o.status = 'CANCELLED'
              AND COALESCE(o.updated_at, o.created_at) >= :start_time
              AND COALESCE(o.updated_at, o.created_at) < :cutoff_time
        ) affected
        ORDER BY tenant_id, branch_id, business_date
    """)
    try:
        with engine.connect() as conn:
            rows = conn.execute(
                query,
                {PARAM_START_TIME: start_time, PARAM_CUTOFF_TIME: cutoff_time, "tz": tz_name},
            ).fetchall()
        return [(str(r[0]), str(r[1]), r[2]) for r in rows if r[2] is not None]
    except SQLAlchemyError as ex:
        logger.exception("Lỗi khi xác định các nhóm doanh thu bị ảnh hưởng: %s", ex)
        raise


def _filter_df_by_groups(
    df: pd.DataFrame,
    date_col: str,
    group_set: set[tuple[str, str, date]],
    tz_name: str
) -> pd.DataFrame:
    """Lọc DataFrame theo tập (tenant_id, branch_id, business_date) sau khi chuẩn hóa múi giờ."""
    if df.empty or not group_set:
        return df.iloc[0:0].copy()
    ts = pd.to_datetime(df[date_col], utc=True).dt.tz_convert(tz_name).dt.date
    mask = [
        (str(t), str(b), d) in group_set
        for t, b, d in zip(df["tenant_id"], df["branch_id"], ts)
    ]
    return df[mask].copy()


def extract_revenue_source_for_groups(
    engine,
    affected_groups: list[tuple[str, str, date]],
    cutoff_time: datetime,
    tz_name: str = DEFAULT_TIMEZONE
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """
    Trích xuất toàn bộ bản ghi thanh toán SUCCESS và đơn CANCELLED thuộc các nhóm ngày bị ảnh hưởng
    với ranh giới nghiêm ngặt < cutoff_time để tính lại trọn vẹn từng ngày (tránh ghi đè thiếu).
    """
    if not affected_groups:
        return pd.DataFrame(), pd.DataFrame()

    group_set = set(affected_groups)
    min_date = min(g[2] for g in affected_groups)
    max_date = max(g[2] for g in affected_groups)

    payments_query = text("""
        SELECT
            p.id AS payment_id,
            p.order_id,
            p.tenant_id,
            o.branch_id,
            p.amount_paid,
            p.payment_status,
            p.recorded_at,
            o.status AS order_status,
            o.subtotal,
            o.time_charge,
            o.tax_amount,
            o.discount_amount,
            o.total_amount,
            o.created_at AS order_created_at
        FROM public.payment_records p
        JOIN public.orders o ON o.id = p.order_id AND o.tenant_id = p.tenant_id
        WHERE p.payment_status = 'SUCCESS'
          AND p.recorded_at < :cutoff_time
          AND (p.recorded_at AT TIME ZONE :tz)::date >= :min_date
          AND (p.recorded_at AT TIME ZONE :tz)::date <= :max_date
    """)

    cancelled_query = text("""
        SELECT
            o.id AS order_id,
            o.tenant_id,
            o.branch_id,
            o.status,
            COALESCE(o.updated_at, o.created_at) AS cancelled_at
        FROM public.orders o
        WHERE o.status = 'CANCELLED'
          AND COALESCE(o.updated_at, o.created_at) < :cutoff_time
          AND (COALESCE(o.updated_at, o.created_at) AT TIME ZONE :tz)::date >= :min_date
          AND (COALESCE(o.updated_at, o.created_at) AT TIME ZONE :tz)::date <= :max_date
    """)

    params = {
        PARAM_CUTOFF_TIME: cutoff_time,
        "tz": tz_name,
        "min_date": min_date,
        "max_date": max_date,
    }
    try:
        with engine.connect() as conn:
            payments_df = pd.read_sql_query(payments_query, conn, params=params)
            cancelled_df = pd.read_sql_query(cancelled_query, conn, params=params)
        payments_df = _filter_df_by_groups(payments_df, "recorded_at", group_set, tz_name)
        cancelled_df = _filter_df_by_groups(cancelled_df, "cancelled_at", group_set, tz_name)
        return payments_df, cancelled_df
    except SQLAlchemyError as ex:
        logger.exception("Lỗi khi trích xuất dữ liệu doanh thu theo nhóm ngày: %s", ex)
        raise


def extract_paid_order_items_for_groups(
    engine,
    affected_groups: list[tuple[str, str, date]],
    cutoff_time: datetime,
    tz_name: str = DEFAULT_TIMEZONE
) -> pd.DataFrame:
    """
    Trích xuất toàn bộ chi tiết món thuộc các đơn hàng đã thanh toán SUCCESS (< cutoff_time)
    trong các nhóm (tenant_id, branch_id, business_date) bị ảnh hưởng.
    """
    if not affected_groups:
        return pd.DataFrame()

    group_set = set(affected_groups)
    min_date = min(g[2] for g in affected_groups)
    max_date = max(g[2] for g in affected_groups)

    query = text("""
        WITH paid_orders AS (
            SELECT
                p.order_id,
                p.tenant_id,
                o.branch_id,
                MAX(p.recorded_at) AS paid_at
            FROM public.payment_records p
            JOIN public.orders o ON o.id = p.order_id AND o.tenant_id = p.tenant_id
            WHERE p.payment_status = 'SUCCESS'
              AND p.recorded_at < :cutoff_time
            GROUP BY p.order_id, p.tenant_id, o.branch_id
        )
        SELECT
            oi.id AS order_item_id,
            oi.order_id,
            po.tenant_id,
            po.branch_id,
            oi.catalog_item_id,
            oi.quantity,
            oi.total_price,
            po.paid_at
        FROM public.order_items oi
        JOIN paid_orders po ON po.order_id = oi.order_id
        WHERE (po.paid_at AT TIME ZONE :tz)::date >= :min_date
          AND (po.paid_at AT TIME ZONE :tz)::date <= :max_date
    """)
    try:
        with engine.connect() as conn:
            items_df = pd.read_sql_query(
                query,
                conn,
                params={
                    PARAM_CUTOFF_TIME: cutoff_time,
                    "tz": tz_name,
                    "min_date": min_date,
                    "max_date": max_date,
                },
            )
        return _filter_df_by_groups(items_df, "paid_at", group_set, tz_name)
    except SQLAlchemyError as ex:
        logger.exception("Lỗi khi trích xuất chi tiết món đã thanh toán: %s", ex)
        raise


def extract_affected_sessions_full_days(
    engine,
    start_time: datetime,
    cutoff_time: datetime
) -> tuple[pd.DataFrame, set[str]]:
    """
    Tìm các resource_id có phiên COMPLETED thay đổi trong [start_time, cutoff_time),
    sau đó trích xuất toàn bộ phiên COMPLETED (< cutoff_time) của các resource đó
    trong vùng ngày bị ảnh hưởng để tính lại trọn vẹn từng ngày.
    Trả về (sessions_df, affected_resource_ids).
    """
    changed_query = text("""
        SELECT DISTINCT s.resource_id,
               MIN(s.start_time) AS min_start,
               MAX(COALESCE(s.end_time, s.start_time + make_interval(mins => COALESCE(s.duration_minutes, 0)))) AS max_end
        FROM public.sessions s
        WHERE s.status = 'COMPLETED'
          AND s.updated_at >= :start_time
          AND s.updated_at < :cutoff_time
        GROUP BY s.resource_id
    """)
    try:
        with engine.connect() as conn:
            changed_rows = conn.execute(
                changed_query,
                {PARAM_START_TIME: start_time, PARAM_CUTOFF_TIME: cutoff_time},
            ).fetchall()
            if not changed_rows:
                return pd.DataFrame(), set()

            resource_ids = {str(r[0]) for r in changed_rows}
            min_start = min(r[1] for r in changed_rows if r[1] is not None) - timedelta(days=1)
            max_end = max(r[2] for r in changed_rows if r[2] is not None) + timedelta(days=1)

            full_query = text("""
                SELECT
                    s.id AS session_id,
                    s.tenant_id,
                    s.branch_id,
                    s.resource_id,
                    s.order_id,
                    s.pricing_policy_id,
                    s.start_time,
                    s.end_time,
                    s.duration_minutes,
                    s.time_charge,
                    s.status,
                    s.created_at,
                    s.updated_at
                FROM public.sessions s
                WHERE s.status = 'COMPLETED'
                  AND s.updated_at < :cutoff_time
                  AND s.start_time < :cutoff_time
                  AND s.start_time <= :max_end
                  AND COALESCE(s.end_time, s.start_time + make_interval(mins => COALESCE(s.duration_minutes, 0))) >= :min_start
            """)
            sessions_df = pd.read_sql_query(
                full_query,
                conn,
                params={
                    PARAM_CUTOFF_TIME: cutoff_time,
                    "min_start": min_start,
                    "max_end": max_end,
                },
            )
        if not sessions_df.empty:
            sessions_df = sessions_df[
                sessions_df["resource_id"].astype(str).isin(resource_ids)
            ].copy()
        return sessions_df, resource_ids
    except SQLAlchemyError as ex:
        logger.exception("Lỗi khi trích xuất đầy đủ các phiên bị ảnh hưởng: %s", ex)
        raise
