package com.multiindustry.platform.common.util;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * Cung cấp thời gian chuẩn máy chủ UTC để phục vụ kiểm toán và tính cước giờ tất định.
 * Có thể mock được trong các bài kiểm thử unit test.
 */
@Component
public class ClockProvider {

    private final Clock clock = Clock.systemUTC();

    // TODO: Triển khai now(): OffsetDateTime (chuẩn UTC)
    public OffsetDateTime now() {
        return OffsetDateTime.now(clock);
    }

    // TODO: Triển khai getClock(): Clock
    public Clock getClock() {
        return clock;
    }
}
