"""
Module biến đổi dữ liệu (Transform) và kiểm định chất lượng (Data Quality Gate).
"""
import logging

logger = logging.getLogger(__name__)

def transform_daily_revenue(orders_df, sessions_df):
    """
    Biến đổi và tổng hợp doanh thu hàng ngày theo chi nhánh (fact_daily_revenue).
    """
    # TODO: Lọc chỉ lấy orders có status = 'COMPLETED'
    # TODO: Tách product_revenue và time_service_revenue
    # TODO: Tính tổng total_revenue = product_revenue + time_service_revenue
    # TODO: Tính average_order_value
    # TODO: Kiểm định chất lượng: total_revenue >= 0
    # TODO: Trả về DataFrame sẵn sàng nạp vào Fact
    pass

def transform_resource_utilization(sessions_df, resources_df):
    """
    Tính toán tỷ lệ lấp đầy bàn/phòng trong ngày (fact_resource_utilization).
    """
    # TODO: Tính tổng số giờ có khách occupied_hours từ duration_minutes
    # TODO: Tính occupancy_rate_percentage = (occupied_hours / available_hours) * 100
    # TODO: Trả về DataFrame Fact
    pass
