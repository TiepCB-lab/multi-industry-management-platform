package com.multiindustry.platform.common.util;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

public final class BusinessTimeWindow {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final OffsetDateTime MIN_TIME = OffsetDateTime.parse("1970-01-01T00:00:00Z");
    public static final OffsetDateTime MAX_TIME = OffsetDateTime.parse("2999-12-31T23:59:59Z");
    public static final int MAX_LIST_LIMIT = 500;

    private BusinessTimeWindow() { }

    public static void validateRange(LocalDate from, LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new BusinessRuleException("Khoảng ngày không hợp lệ");
        }
    }

    public static OffsetDateTime rangeStart(LocalDate from) {
        return from == null ? MIN_TIME : from.atStartOfDay(BUSINESS_ZONE).toOffsetDateTime();
    }

    public static OffsetDateTime rangeEnd(LocalDate to) {
        return to == null ? MAX_TIME : to.plusDays(1).atStartOfDay(BUSINESS_ZONE).toOffsetDateTime();
    }

    public static OffsetDateTime todayStart() {
        return LocalDate.now(BUSINESS_ZONE).atStartOfDay(BUSINESS_ZONE).toOffsetDateTime();
    }

    public static Pageable limitPageable(Integer limit) {
        return limit == null ? Pageable.unpaged() : PageRequest.of(0, Math.clamp(limit, 1, MAX_LIST_LIMIT));
    }
}
