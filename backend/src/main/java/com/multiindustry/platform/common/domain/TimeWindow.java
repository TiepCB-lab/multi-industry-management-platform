package com.multiindustry.platform.common.domain;

import java.io.Serializable;
import java.time.OffsetDateTime;

/**
 * Value Object đại diện cho khoảng thời gian sử dụng tài nguyên (bàn/phòng).
 */
public record TimeWindow(OffsetDateTime startTime, OffsetDateTime endTime) implements Serializable {

    // TODO: Thêm validation startTime không được null và startTime <= endTime (nếu endTime != null)
    // TODO: Khai báo phương thức tính tổng số phút calculateDurationMinutes()
    // TODO: Khai báo phương thức kiểm tra phiên đã đóng isClosed()
}
