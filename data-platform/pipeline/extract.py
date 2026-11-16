"""
Module trích xuất dữ liệu tăng dần (Incremental Extract) từ schema public (OLTP).
Đáp ứng yêu cầu WBS 5.4 (TV2):
- Triển khai watermark (last_extracted_time) và cutoff (current_cutoff).
- Hỗ trợ cửa sổ chạy lại (replay window) để xử lý các bản ghi cập nhật muộn.
- Bắt lỗi kết nối và đảm bảo hợp đồng nguồn dữ liệu chuẩn.
"""
import logging
from typing import Optional
from datetime import datetime, timezone, timedelta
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
                params={"start_time": start_time, "cutoff_time": cutoff_time}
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
                params={"start_time": start_time, "cutoff_time": cutoff_time}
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
                text("SELECT id AS tenant_id, name AS tenant_name, status FROM public.tenants"),
                conn
            )
            branches = pd.read_sql_query(
                text("SELECT id AS branch_id, tenant_id, name AS branch_name, city, is_active FROM public.branches"),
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
