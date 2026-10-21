package com.multiindustry.platform.modules.session.domain;

/**
 * Trạng thái của phiên sử dụng thời gian (Bi-a / Karaoke).
 */
public enum SessionStatus {
    ACTIVE,     // Đang mở, đang tính giờ
    COMPLETED,  // Đã kết thúc và chốt cước giờ
    CANCELLED   // Đã hủy do nhầm lẫn
}
