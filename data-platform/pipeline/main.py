"""
Điểm khởi chạy chính của tiến trình Python Batch ETL.
"""
import os
import sys
import logging
from dotenv import load_dotenv

# Thiết lập logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("ETLRunner")

def run_etl_pipeline():
    """
    Điều phối luồng ETL: Extract -> Transform -> Validate -> Load.
    """
    load_dotenv()
    logger.info("Bắt đầu thực thi đường ống ETL...")
    # TODO: Khởi tạo kết nối SQLAlchemy Engine đến PostgreSQL
    # TODO: Đọc last_extracted_time từ bảng etl_batch_log
    # TODO: Gọi extract_incremental_orders và extract_incremental_sessions
    # TODO: Gọi transform_daily_revenue và transform_resource_utilization
    # TODO: Gọi load_fact_daily_revenue và load_fact_resource_utilization
    # TODO: Cập nhật trạng thái SUCCESS vào etl_batch_log
    logger.info("Hoàn tất mẻ ETL.")

if __name__ == "__main__":
    run_etl_pipeline()
