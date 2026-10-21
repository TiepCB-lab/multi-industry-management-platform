package com.multiindustry.platform.modules.resource.domain;

/**
 * Trạng thái vận hành của tài nguyên (bàn / phòng).
 */
public enum ResourceStatus {
    AVAILABLE,    // Đang trống, sẵn sàng phục vụ
    OCCUPIED,     // Đang có khách sử dụng
    MAINTENANCE,  // Đang bảo trì, sửa chữa
    RESERVED      // Đã được đặt trước
}
