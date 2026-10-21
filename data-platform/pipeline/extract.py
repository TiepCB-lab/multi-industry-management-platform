"""
Module trích xuất dữ liệu tăng dần (Incremental Extract) từ schema public (OLTP).
"""
import logging

logger = logging.getLogger(__name__)

def extract_incremental_orders(engine, last_extracted_time):
    """
    Trích xuất danh sách đơn hàng đã hoàn tất từ schema public kể từ mốc last_extracted_time.
    """
    # TODO: Thực thi câu lệnh SQL SELECT từ public.orders và public.order_items
    # TODO: Trả về pandas DataFrame
    pass

def extract_incremental_sessions(engine, last_extracted_time):
    """
    Trích xuất danh sách phiên sử dụng đã kết thúc từ public.sessions.
    """
    # TODO: Thực thi câu lệnh SQL SELECT từ public.sessions
    # TODO: Trả về pandas DataFrame
    pass
