package com.multiindustry.platform.common.util;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.OffsetDateTime;

/**
 * Cung cấp thời gian chuẩn máy chủ UTC để phục vụ kiểm toán và tính cước giờ tất định.
 * Có thể mock được trong các bài kiểm thử unit test.
 */
@Component
public class ClockProvider {

    private final Clock clock = Clock.systemUTC();

    public OffsetDateTime now() {
        return OffsetDateTime.now(clock);
    }

    public Clock getClock() {
        return clock;
    }
}
