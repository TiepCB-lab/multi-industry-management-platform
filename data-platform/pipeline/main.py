"""
Điểm khởi chạy chính của tiến trình Python Batch ETL.
Điều phối toàn bộ luồng: Trích xuất -> Biến đổi -> Kiểm tra chất lượng -> Nạp lũy thừa nguyên tử -> Ghi nhật ký mẻ.
Đáp ứng yêu cầu WBS 5.4 & 6.1 (TV2):
- Watermark & Cutoff window.
- Data Quality Gate trước khi nạp Fact table.
- Nạp lũy thừa (Idempotent Load) theo đúng grain trong một Transaction nguyên tử.
- Checkpoint và trạng thái chỉ cập nhật khi thành công; hỗ trợ retry an toàn.
"""
import os
import sys
import uuid
import logging
from contextlib import nullcontext
from types import SimpleNamespace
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
    compute_extraction_window,
    extract_incremental_orders,
    extract_order_items,
    extract_incremental_sessions,
    extract_dimension_sources,
    extract_affected_revenue_groups,
    extract_revenue_source_for_groups,
    extract_paid_order_items_for_groups,
    extract_affected_sessions_full_days
)
from transform import (
    generate_dim_dates,
    generate_dim_dates_from_keys,
    transform_daily_revenue,
    transform_daily_revenue_from_payments,
    transform_resource_utilization,
    transform_product_sales,
    transform_product_sales_from_paid_items
)
from quality_checks import run_data_quality_gate
from load import (
    load_dim_dates,
    load_dimensions,
    load_fact_daily_revenue,
    load_fact_resource_utilization,
    load_fact_product_sales,
    load_batch_idempotent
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
    Lấy mốc thời gian trích xuất gần nhất từ bảng analytics.etl_batch_log (chỉ lấy mẻ SUCCESS).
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
                ts = result[0]
                return ts if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)
    except Exception as e:
        logger.warning("Chưa đọc được mốc thời gian trước đó (bảng log có thể chưa có dữ liệu): %s", e)

    # Mặc định lấy từ thời điểm khởi tạo dự án
    return datetime(2026, 10, 1, 0, 0, 0, tzinfo=timezone.utc)

def start_batch_log(engine) -> uuid.UUID:
    """
    Tạo bản ghi mẻ ETL mới với trạng thái RUNNING.
    Lưu ý: Checkpoint (last_extracted_timestamp) khởi tạo là NULL,
    chỉ được cập nhật giá trị chính thức khi mẻ hoàn tất thành công.
    """
    batch_id = uuid.uuid4()
    query = text("""
        INSERT INTO analytics.etl_batch_log (
            batch_id, started_at, status, last_extracted_timestamp
        ) VALUES (
            :batch_id, :started_at, 'RUNNING', NULL
        )
    """)
    with engine.begin() as conn:
        conn.execute(query, {
            "batch_id": batch_id,
            "started_at": datetime.now(timezone.utc)
        })
    return batch_id

def finish_batch_log(
    engine,
    batch_id: uuid.UUID,
    status: str,
    records_extracted: int,
    records_loaded: int,
    checkpoint_timestamp: Optional[datetime] = None,
    error_message: Optional[str] = None
) -> None:
    """
    Cập nhật kết quả hoàn tất mẻ ETL vào bảng log.
    Chỉ cập nhật checkpoint (last_extracted_timestamp) khi trạng thái là SUCCESS.
    """
    if status == "SUCCESS":
        query = text("""
            UPDATE analytics.etl_batch_log
            SET completed_at = :completed_at,
                status = 'SUCCESS',
                last_extracted_timestamp = :checkpoint,
                records_extracted = :extracted,
                records_loaded = :loaded,
                error_message = :err
            WHERE batch_id = :batch_id
        """)
        params = {
            "completed_at": datetime.now(timezone.utc),
            "checkpoint": checkpoint_timestamp,
            "extracted": records_extracted,
            "loaded": records_loaded,
            "err": error_message,
            "batch_id": batch_id
        }
    else:
        query = text("""
            UPDATE analytics.etl_batch_log
            SET completed_at = :completed_at,
                status = :status,
                records_extracted = :extracted,
                records_loaded = :loaded,
                error_message = :err
            WHERE batch_id = :batch_id
        """)
        params = {
            "completed_at": datetime.now(timezone.utc),
            "status": status,
            "extracted": records_extracted,
            "loaded": records_loaded,
            "err": error_message,
            "batch_id": batch_id
        }

    with engine.begin() as conn:
        conn.execute(query, params)

def run_etl_pipeline(
    current_cutoff: Optional[datetime] = None,
    replay_window_minutes: int = 0
) -> int:
    """
    Điều phối toàn bộ luồng ETL: Extract -> Transform -> Quality Gate -> Atomic Idempotent Load.
    Trả về mã thoát: 0 khi thành công, 1 khi có lỗi.
    """
    load_dotenv()
    engine = get_database_engine()

    if current_cutoff is None:
        current_cutoff = datetime.now(timezone.utc)

    logger.info("=== BẮT ĐẦU THỰC THI ĐƯỜNG ỐNG PYTHON BATCH ETL ===")
    
    # 1. Khởi tạo bản ghi nhật ký mẻ
    try:
        last_extracted_time = get_last_successful_timestamp(engine)
        batch_id = start_batch_log(engine)
        logger.info("Khởi tạo mẻ ETL %s (Trích xuất từ: %s đến cutoff: %s)", batch_id, last_extracted_time, current_cutoff)
    except Exception as e:
        logger.exception("Lỗi khi kết nối hoặc khởi tạo nhật ký mẻ ETL: %s", e)
        return 1

    records_extracted = 0
    records_loaded = 0

    try:
        # 2. Giai đoạn TRÍCH XUẤT (EXTRACT) với Watermark & Cutoff Window
        start_time, cutoff_time = compute_extraction_window(
            last_extracted_time, current_cutoff, replay_window_minutes
        )
        with engine.connect() as source_conn:
            source_conn.execution_options(isolation_level="REPEATABLE READ")
            with source_conn.begin():
                source = SimpleNamespace(connect=lambda: nullcontext(source_conn))
                dims = extract_dimension_sources(source)
                affected_groups = extract_affected_revenue_groups(source, start_time, cutoff_time)
                payments_df, cancelled_df = extract_revenue_source_for_groups(source, affected_groups, cutoff_time)
                if not payments_df.empty and (payments_df["amount_paid"].isna().any() or (payments_df["amount_paid"] < 0).any()):
                    raise ValueError("Dữ liệu thanh toán có số tiền không hợp lệ; mẻ chưa được nạp")
                paid_items_df = extract_paid_order_items_for_groups(source, affected_groups, cutoff_time)
                sessions_df, _ = extract_affected_sessions_full_days(source, start_time, cutoff_time)

        records_extracted = len(payments_df) + len(cancelled_df) + len(sessions_df) + len(paid_items_df)

        # 3. Giai đoạn BIẾN ĐỔI (TRANSFORM)
        revenue_fact_df = transform_daily_revenue_from_payments(payments_df, cancelled_df)
        util_fact_df = transform_resource_utilization(sessions_df)
        sales_fact_df = transform_product_sales_from_paid_items(paid_items_df)

        # 4. Giai đoạn KIỂM ĐỊNH CHẤT LƯỢNG DỮ LIỆU (DATA QUALITY GATE)
        clean_rev, clean_util, clean_sales, violations = run_data_quality_gate(
            revenue_fact_df, util_fact_df, sales_fact_df, dims
        )
        if violations:
            raise ValueError(f"Quality Gate thất bại: {len(violations)} vi phạm; mẻ chưa được nạp")

        # Đảm bảo dim_date luôn bao phủ mọi date_key có trong Fact (tránh lỗi FK)
        date_keys: set[int] = set()
        for df in (clean_rev, clean_util, clean_sales):
            if not df.empty and "date_key" in df.columns:
                date_keys.update(int(k) for k in df["date_key"].tolist())
        dim_dates_df = generate_dim_dates_from_keys(date_keys)

        # 5. Giai đoạn NẠP LŨY THỪA NGUYÊN TỬ (ATOMIC IDEMPOTENT LOAD)
        c_rev, c_util, c_sales = load_batch_idempotent(
            engine, dim_dates_df, dims, clean_rev, clean_util, clean_sales
        )
        records_loaded = c_rev + c_util + c_sales

        # 6. Ghi nhận thành công & cập nhật checkpoint
        finish_batch_log(
            engine,
            batch_id,
            "SUCCESS",
            records_extracted,
            records_loaded,
            checkpoint_timestamp=cutoff_time,
            error_message=None
        )
        logger.info("=== HOÀN TẤT MẺ ETL THÀNH CÔNG: %d bản ghi trích xuất, %d bản ghi nạp vào Data Mart ===", records_extracted, records_loaded)
        return 0

    except Exception as ex:
        logger.exception("Đã xảy ra lỗi trong quá trình thực thi mẻ ETL: %s", ex)
        try:
            finish_batch_log(engine, batch_id, "FAILED", records_extracted, records_loaded, error_message=str(ex))
        except Exception as log_ex:
            logger.exception("Không thể ghi log trạng thái FAILED: %s", log_ex)
        return 1

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Multi-Industry Management Platform Python Batch ETL Runner.")
    parser.add_argument("--replay-window", type=int, default=0, help="Độ rộng cửa sổ chạy lại (phút)")
    cli_args = parser.parse_args()

    sys_exit_code = run_etl_pipeline(replay_window_minutes=cli_args.replay_window)
    sys.exit(sys_exit_code)
