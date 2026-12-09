"""
Điểm khởi chạy chính của tiến trình Python Batch ETL.
Điều phối toàn bộ luồng: Trích xuất -> Biến đổi -> Kiểm tra chất lượng -> Nạp lũy thừa nguyên tử -> Ghi nhật ký mẻ.
Đáp ứng yêu cầu WBS 5.4 & 6.1 (TV2):
- Watermark & Cutoff window.
- Data Quality Gate trước khi nạp Fact table.
- Nạp lũy thừa (Idempotent Load) theo đúng grain trong một Transaction nguyên tử.
- Checkpoint và trạng thái chỉ cập nhật khi thành công; hỗ trợ retry an toàn.
"""
import argparse
import os
import signal
import sys
import threading
import time
import uuid
import logging
from contextlib import contextmanager, nullcontext
from types import SimpleNamespace
from typing import Callable, Mapping, Optional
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

ETL_ADVISORY_LOCK_KEY = 610202601


def _parse_non_negative_int(raw: Optional[str], default: int = 0) -> int:
    if raw is None or not str(raw).strip():
        return default
    value = int(str(raw).strip())
    if value < 0:
        raise ValueError(f"Giá trị cấu hình ETL phải >= 0, nhận được: {value}")
    return value


def is_analytics_schema_ready(engine) -> bool:
    """Kiểm tra bảng analytics.etl_batch_log đã được Flyway khởi tạo hay chưa."""
    query = text("SELECT to_regclass('analytics.etl_batch_log')")
    try:
        with engine.connect() as conn:
            return conn.execute(query).scalar() is not None
    except Exception as ex:
        logger.debug("Chưa thể kiểm tra schema analytics: %s", ex)
        return False


def wait_for_analytics_schema(
    engine,
    timeout_seconds: float = 120,
    poll_seconds: float = 2.0,
    stop_event: Optional[threading.Event] = None,
) -> bool:
    """Chờ schema analytics sẵn sàng (khi backend đang chạy Flyway trên DB mới)."""
    deadline = time.monotonic() + max(0.0, float(timeout_seconds))
    while True:
        if stop_event is not None and stop_event.is_set():
            return False
        if is_analytics_schema_ready(engine):
            return True
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            logger.warning("Hết thời gian chờ schema analytics sẵn sàng (%ss).", timeout_seconds)
            return False
        sleep_for = min(max(0.01, float(poll_seconds)), remaining)
        logger.info("Đang chờ backend hoàn tất migration schema analytics (thử lại sau %.1fs)...", sleep_for)
        if stop_event is not None:
            if stop_event.wait(sleep_for):
                return False
        else:
            time.sleep(sleep_for)


@contextmanager
def etl_execution_lock(engine, lock_key: int = ETL_ADVISORY_LOCK_KEY):
    """Khóa advisory lock mức session của PostgreSQL để chống hai mẻ ETL chạy chồng nhau."""
    acquire_query = text("SELECT pg_try_advisory_lock(:lock_key)")
    release_query = text("SELECT pg_advisory_unlock(:lock_key)")
    with engine.connect() as lock_conn:
        acquired = bool(lock_conn.execute(acquire_query, {"lock_key": lock_key}).scalar())
        lock_conn.commit()
        try:
            yield acquired
        finally:
            if acquired:
                try:
                    lock_conn.execute(release_query, {"lock_key": lock_key})
                    lock_conn.commit()
                except Exception as unlock_ex:
                    logger.warning("Không thể gọi pg_advisory_unlock (khóa tự nhả khi đóng kết nối): %s", unlock_ex)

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

def _execute_locked_batch(
    engine,
    current_cutoff: datetime,
    replay_window_minutes: int,
) -> int:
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


def run_etl_pipeline(
    current_cutoff: Optional[datetime] = None,
    replay_window_minutes: int = 0,
    schema_wait_seconds: float = 0,
    stop_event: Optional[threading.Event] = None,
) -> int:
    """
    Điều phối toàn bộ luồng ETL: Extract -> Transform -> Quality Gate -> Atomic Idempotent Load.
    Trả về mã thoát: 0 khi thành công (hoặc bỏ qua do có mẻ khác đang giữ khóa), 1 khi có lỗi.
    """
    load_dotenv()
    engine = get_database_engine()

    if current_cutoff is None:
        current_cutoff = datetime.now(timezone.utc)

    logger.info("=== BẮT ĐẦU THỰC THI ĐƯỜNG ỐNG PYTHON BATCH ETL ===")
    try:
        if schema_wait_seconds > 0 and not wait_for_analytics_schema(
            engine,
            timeout_seconds=schema_wait_seconds,
            stop_event=stop_event,
        ):
            return 1

        try:
            with etl_execution_lock(engine) as lock_acquired:
                if not lock_acquired:
                    logger.warning("Một mẻ ETL khác đang chạy; bỏ qua lượt này.")
                    return 0
                return _execute_locked_batch(engine, current_cutoff, replay_window_minutes)
        except Exception as ex:
            logger.exception("Lỗi khi xin khóa thực thi ETL: %s", ex)
            return 1
    finally:
        engine.dispose()


def parse_runtime_config(
    argv: Optional[list[str]] = None,
    environ: Optional[Mapping[str, str]] = None,
) -> argparse.Namespace:
    """Đọc cấu hình thực thi ETL từ biến môi trường và cho phép ghi đè bằng tham số CLI."""
    env = os.environ if environ is None else environ
    default_interval = _parse_non_negative_int(env.get("ETL_INTERVAL_SECONDS"), default=0)
    default_replay = _parse_non_negative_int(env.get("ETL_REPLAY_WINDOW_MINUTES"), default=0)
    default_schema_wait = _parse_non_negative_int(env.get("ETL_SCHEMA_WAIT_SECONDS"), default=0)

    parser = argparse.ArgumentParser(description="Multi-Industry Management Platform Python Batch ETL Runner.")
    parser.add_argument(
        "--replay-window",
        type=int,
        default=default_replay,
        help="Độ rộng cửa sổ chạy lại (phút)",
    )
    parser.add_argument(
        "--interval-seconds",
        type=int,
        default=default_interval,
        help="Chu kỳ tự động chạy lại ETL (giây); 0 = chỉ chạy 1 lần rồi thoát",
    )
    parser.add_argument(
        "--schema-wait-seconds",
        type=int,
        default=default_schema_wait,
        help="Thời gian tối đa chờ schema analytics sẵn sàng sau Flyway (giây)",
    )
    args = parser.parse_args(argv)
    if args.replay_window < 0 or args.interval_seconds < 0 or args.schema_wait_seconds < 0:
        parser.error("Các tham số --replay-window, --interval-seconds, --schema-wait-seconds phải >= 0.")
    return args


def run_etl_scheduler(
    interval_seconds: float,
    replay_window_minutes: int = 0,
    schema_wait_seconds: float = 0,
    stop_event: Optional[threading.Event] = None,
    runner: Optional[Callable[..., int]] = None,
) -> int:
    """
    Chạy ETL 1 lần (khi interval_seconds <= 0) hoặc lặp định kỳ cho tới khi stop_event được bật.
    """
    execute = run_etl_pipeline if runner is None else runner
    if interval_seconds <= 0:
        return execute(
            replay_window_minutes=replay_window_minutes,
            schema_wait_seconds=schema_wait_seconds,
            stop_event=stop_event,
        )

    stopper = threading.Event() if stop_event is None else stop_event
    logger.info(
        "Khởi chạy ETL scheduler: chu kỳ=%ss, replay_window=%sm, schema_wait=%ss",
        interval_seconds,
        replay_window_minutes,
        schema_wait_seconds,
    )
    while not stopper.is_set():
        try:
            exit_code = execute(
                replay_window_minutes=replay_window_minutes,
                schema_wait_seconds=schema_wait_seconds,
                stop_event=stopper,
            )
            if exit_code != 0:
                logger.warning("Lượt ETL kết thúc với mã lỗi %s; sẽ tự thử lại ở chu kỳ tiếp theo.", exit_code)
        except Exception as ex:
            logger.exception("Lỗi không mong đợi trong vòng lặp ETL scheduler: %s", ex)

        if stopper.wait(interval_seconds):
            break

    logger.info("ETL scheduler đã nhận tín hiệu dừng và kết thúc an toàn.")
    return 0


def _install_shutdown_handlers(stop_event: threading.Event) -> None:
    def _handle_signal(signum, _frame):
        logger.info("Nhận tín hiệu dừng (%s); đang tắt ETL an toàn...", signum)
        stop_event.set()

    for sig_name in ("SIGINT", "SIGTERM"):
        sig = getattr(signal, sig_name, None)
        if sig is not None:
            signal.signal(sig, _handle_signal)


if __name__ == "__main__":
    load_dotenv()
    cli_args = parse_runtime_config()
    shutdown_event = threading.Event()
    if cli_args.interval_seconds > 0:
        _install_shutdown_handlers(shutdown_event)

    sys_exit_code = run_etl_scheduler(
        interval_seconds=cli_args.interval_seconds,
        replay_window_minutes=cli_args.replay_window,
        schema_wait_seconds=cli_args.schema_wait_seconds,
        stop_event=shutdown_event,
    )
    sys.exit(sys_exit_code)
