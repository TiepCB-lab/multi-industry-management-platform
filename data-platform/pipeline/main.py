"""
Điểm khởi chạy chính của tiến trình Python Batch ETL.
Điều phối toàn bộ luồng: Trích xuất -> Biến đổi -> Kiểm tra chất lượng -> Nạp lũy thừa -> Ghi nhật ký mẻ.
Đáp ứng yêu cầu WBS 5.4 (TV2):
- Watermark & Cutoff window.
- Data Quality Gate trước khi nạp Fact table.
"""
import os
import sys
import uuid
import logging
from typing import Optional
from datetime import datetime, timezone
from dotenv import load_dotenv
try:
    from sqlalchemy import create_engine, text  # type: ignore
except ImportError:
    def create_engine(*args, **kwargs):
        raise RuntimeError("SQLAlchemy chưa được cài đặt trong môi trường hiện tại.")

    def text(query: str):
        return query

from extract import (
    extract_incremental_orders,
    extract_order_items,
    extract_incremental_sessions,
    extract_dimension_sources
)
from transform import (
    generate_dim_dates,
    transform_daily_revenue,
    transform_resource_utilization,
    transform_product_sales
)
from quality_checks import run_data_quality_gate
from load import (
    load_dim_dates,
    load_dimensions,
    load_fact_daily_revenue,
    load_fact_resource_utilization,
    load_fact_product_sales
)

# Thiết lập logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("ETLRunner")

def get_database_engine():
    """
    Tạo SQLAlchemy Engine kết nối đến CSDL PostgreSQL.
    """
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        user = os.getenv("POSTGRES_USER", "postgres")
        # Không gán cứng mật khẩu mặc định để tuân thủ quy tắc bảo mật Sonar S2068
        password = os.getenv("POSTGRES_PASSWORD")  # NOSONAR
        host = os.getenv("POSTGRES_HOST", "localhost")
        port = os.getenv("POSTGRES_PORT", "5432")
        db_name = os.getenv("POSTGRES_DB", "mimp_db")
        auth = f"{user}:{password}@" if password else f"{user}@"
        db_url = f"postgresql+psycopg2://{auth}{host}:{port}/{db_name}"
    elif db_url.startswith("postgresql://"):
        db_url = db_url.replace("postgresql://", "postgresql+psycopg2://", 1)
    
    return create_engine(db_url, pool_pre_ping=True)

def get_last_successful_timestamp(engine) -> datetime:
    """
    Lấy mốc thời gian trích xuất gần nhất từ bảng analytics.etl_batch_log.
    """
    query = text("""
        SELECT MAX(last_extracted_timestamp) AS last_ts
        FROM analytics.etl_batch_log
        WHERE status = 'SUCCESS'
    """)
    try:
        with engine.connect() as conn:
            result = conn.execute(query).fetchone()
            if result and result[0]:
                return result[0]
    except Exception as e:
        logger.warning("Chưa đọc được mốc thời gian trước đó (bảng log có thể chưa có dữ liệu): %s", e)

    # Mặc định lấy từ thời điểm khởi tạo dự án
    return datetime(2026, 10, 1, 0, 0, 0, tzinfo=timezone.utc)

def start_batch_log(engine, current_cutoff: datetime) -> uuid.UUID:
    """
    Tạo bản ghi mẻ ETL mới với trạng thái RUNNING.
    """
    batch_id = uuid.uuid4()
    query = text("""
        INSERT INTO analytics.etl_batch_log (
            batch_id, started_at, status, last_extracted_timestamp
        ) VALUES (
            :batch_id, :started_at, 'RUNNING', :cutoff
        )
    """)
    with engine.begin() as conn:
        conn.execute(query, {
            "batch_id": batch_id,
            "started_at": datetime.now(timezone.utc),
            "cutoff": current_cutoff
        })
    return batch_id

def finish_batch_log(engine, batch_id: uuid.UUID, status: str, records_extracted: int, records_loaded: int, error_message: Optional[str] = None):
    """
    Cập nhật kết quả hoàn tất mẻ ETL vào bảng log.
    """
    query = text("""
        UPDATE analytics.etl_batch_log
        SET completed_at = :completed_at,
            status = :status,
            records_extracted = :extracted,
            records_loaded = :loaded,
            error_message = :err
        WHERE batch_id = :batch_id
    """)
    with engine.begin() as conn:
        conn.execute(query, {
            "batch_id": batch_id,
            "completed_at": datetime.now(timezone.utc),
            "status": status,
            "extracted": records_extracted,
            "loaded": records_loaded,
            "err": error_message
        })

def run_etl_pipeline(replay_window_minutes: int = 0):
    """
    Điều phối toàn bộ luồng ETL: Extract -> Transform -> Quality Gate -> Load.
    """
    load_dotenv()
    engine = get_database_engine()
    current_cutoff = datetime.now(timezone.utc)

    logger.info("=== BẮT ĐẦU THỰC THI ĐƯỜNG ỐNG PYTHON BATCH ETL ===")
    
    # 1. Khởi tạo bản ghi nhật ký mẻ
    try:
        last_extracted_time = get_last_successful_timestamp(engine)
        batch_id = start_batch_log(engine, current_cutoff)
        logger.info("Khởi tạo mẻ ETL %s (Trích xuất từ: %s đến cutoff: %s)", batch_id, last_extracted_time, current_cutoff)
    except Exception as e:
        logger.exception("Lỗi khi kết nối hoặc khởi tạo nhật ký mẻ ETL: %s", e)
        return

    records_extracted = 0
    records_loaded = 0

    try:
        # 2. Giai đoạn TRÍCH XUẤT (EXTRACT) với Watermark & Cutoff Window
        dims = extract_dimension_sources(engine)
        orders_df = extract_incremental_orders(engine, last_extracted_time, current_cutoff, replay_window_minutes)
        sessions_df = extract_incremental_sessions(engine, last_extracted_time, current_cutoff, replay_window_minutes)

        order_ids = orders_df["order_id"].tolist() if not orders_df.empty else []
        items_df = extract_order_items(engine, order_ids)

        records_extracted = len(orders_df) + len(sessions_df) + len(items_df)

        # 3. Giai đoạn BIẾN ĐỔI (TRANSFORM)
        dim_dates_df = generate_dim_dates()
        revenue_fact_df = transform_daily_revenue(orders_df)
        util_fact_df = transform_resource_utilization(sessions_df)
        sales_fact_df = transform_product_sales(items_df, orders_df)

        # 4. Giai đoạn KIỂM ĐỊNH CHẤT LƯỢNG DỮ LIỆU (DATA QUALITY GATE)
        clean_rev, clean_util, clean_sales, violations = run_data_quality_gate(
            revenue_fact_df, util_fact_df, sales_fact_df, dims
        )

        # 5. Giai đoạn NẠP LŨY THỪA (IDEMPOTENT LOAD)
        load_dim_dates(engine, dim_dates_df)
        load_dimensions(engine, dims)

        c_rev = load_fact_daily_revenue(engine, clean_rev)
        c_util = load_fact_resource_utilization(engine, clean_util)
        c_sales = load_fact_product_sales(engine, clean_sales)

        records_loaded = c_rev + c_util + c_sales

        # 6. Ghi nhận thành công
        err_note = f"Quality Gate: {len(violations)} warnings" if violations else None
        finish_batch_log(engine, batch_id, "SUCCESS", records_extracted, records_loaded, error_message=err_note)
        logger.info("=== HOÀN TẤT MẺ ETL THÀNH CÔNG: %d bản ghi trích xuất, %d bản ghi nạp vào Data Mart ===", records_extracted, records_loaded)

    except Exception as ex:
        logger.exception("Đã xảy ra lỗi trong quá trình thực thi mẻ ETL: %s", ex)
        finish_batch_log(engine, batch_id, "FAILED", records_extracted, records_loaded, error_message=str(ex))
        sys.exit(1)

if __name__ == "__main__":
    run_etl_pipeline()
