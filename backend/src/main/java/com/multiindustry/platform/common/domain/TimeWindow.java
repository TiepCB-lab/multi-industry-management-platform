package com.multiindustry.platform.common.domain;

import java.io.Serializable;
import java.time.Duration;
import java.time.OffsetDateTime;

/**
 * Value Object đại diện cho khoảng thời gian sử dụng tài nguyên (bàn/phòng).
 */
public record TimeWindow(OffsetDateTime startTime, OffsetDateTime endTime) implements Serializable {

    public TimeWindow {
        if (startTime == null) {
            throw new IllegalArgumentException("startTime không được để trống");
        }
        if (endTime != null && startTime.isAfter(endTime)) {
            throw new IllegalArgumentException("startTime (" + startTime + ") không được diễn ra sau endTime (" + endTime + ")");
        }
    }

    public long calculateDurationMinutes() {
        if (endTime == null) {
            return 0L;
        }
        return Math.max(0L, Duration.between(startTime, endTime).toMinutes());
    }

    public boolean isClosed() {
        return endTime != null;
    }
}
