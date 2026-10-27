"""
Module trích xuất dữ liệu tăng dần (Incremental Extract) từ schema public (OLTP).
"""
import logging
import pandas as pd
from sqlalchemy import text
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

def extract_incremental_orders(engine, last_extracted_time):
    """
    Trích xuất danh sách đơn hàng và món đã hoàn tất từ schema public kể từ mốc last_extracted_time.
    """
    logger.info("Đang trích xuất đơn hàng từ public.orders kể từ %s", last_extracted_time)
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
        WHERE o.updated_at >= :last_extracted_time
    """)
    with engine.connect() as conn:
        orders_df = pd.read_sql_query(query, conn, params={"last_extracted_time": last_extracted_time})
    
    logger.info("Đã trích xuất %d đơn hàng", len(orders_df))
    return orders_df

def extract_order_items(engine, order_ids):
    """
    Trích xuất danh sách chi tiết các món trong đơn hàng.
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
    with engine.connect() as conn:
        items_df = pd.read_sql_query(query, conn, params={"order_ids": tuple(order_ids)})
    return items_df

def extract_incremental_sessions(engine, last_extracted_time):
    """
    Trích xuất danh sách phiên sử dụng từ public.sessions kể từ mốc last_extracted_time.
    """
    logger.info("Đang trích xuất phiên sử dụng từ public.sessions kể từ %s", last_extracted_time)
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
        WHERE s.updated_at >= :last_extracted_time
    """)
    with engine.connect() as conn:
        sessions_df = pd.read_sql_query(query, conn, params={"last_extracted_time": last_extracted_time})
        
    logger.info("Đã trích xuất %d phiên sử dụng", len(sessions_df))
    return sessions_df

def extract_dimension_sources(engine):
    """
    Trích xuất dữ liệu nguồn cho các bảng chiều: tenant, branch, resource, catalog_item.
    """
    logger.info("Trích xuất dữ liệu nguồn cho các bảng chiều (Dimensions)...")
    with engine.connect() as conn:
        tenants = pd.read_sql_query(text("SELECT id AS tenant_id, name AS tenant_name, status FROM public.tenants"), conn)
        branches = pd.read_sql_query(text("SELECT id AS branch_id, tenant_id, name AS branch_name, city, is_active FROM public.branches"), conn)
        resources = pd.read_sql_query(text("SELECT id AS resource_id, tenant_id, branch_id, name AS resource_name, resource_type, capacity FROM public.operational_resources"), conn)
        catalog = pd.read_sql_query(text("SELECT id AS catalog_item_id, tenant_id, code AS item_code, name AS item_name, unit FROM public.catalog_items"), conn)
    return {
        "tenants": tenants,
        "branches": branches,
        "resources": resources,
        "catalog": catalog
    }
