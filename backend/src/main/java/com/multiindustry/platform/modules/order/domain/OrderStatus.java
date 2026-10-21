package com.multiindustry.platform.modules.order.domain;

/**
 * Trạng thái của đơn hàng thương mại.
 */
public enum OrderStatus {
    OPEN,             // Đang mở, cho phép thêm/sửa món
    PENDING_PAYMENT,  // Đang chờ thanh toán, khóa sửa món
    COMPLETED,        // Đã thanh toán hoàn tất
    CANCELLED         // Đã hủy đơn
}
