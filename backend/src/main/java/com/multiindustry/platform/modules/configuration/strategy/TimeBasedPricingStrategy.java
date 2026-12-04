package com.multiindustry.platform.modules.configuration.strategy;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;

/**
 * Hiện thực chiến lược định giá theo thời gian (TIME_BASED) cho bàn bi-a và phòng karaoke.
 */
@Component
public class TimeBasedPricingStrategy implements PricingStrategy {

    @Override
    public PricingStrategyType getStrategyType() {
        return PricingStrategyType.TIME_BASED;
    }

    @Override
    public Money calculate(TimeWindow window, PricingPolicy policy) {
        if (window == null || !window.isClosed()) {
            throw new IllegalArgumentException("Khoảng thời gian tính cước phải có điểm kết thúc");
        }
        if (policy == null || policy.getRatePerUnit() == null || policy.getRatePerUnit().signum() < 0
                || policy.getUnitDurationMinutes() <= 0 || policy.getMinimumDurationMinutes() < 0
                || policy.getRoundingMode() == null || policy.getStrategyType() != PricingStrategyType.TIME_BASED) {
            throw new IllegalArgumentException("Chính sách giá theo thời gian không hợp lệ");
        }

        if (policy.getRoundingMode() == com.multiindustry.platform.modules.configuration.domain.RoundingModeType.PRORATED) {
            long seconds = Math.max(Duration.between(window.startTime(), window.endTime()).getSeconds(),
                    (long) policy.getMinimumDurationMinutes() * 60);
            BigDecimal charge = policy.getRatePerUnit().multiply(BigDecimal.valueOf(seconds))
                    .divide(BigDecimal.valueOf((long) policy.getUnitDurationMinutes() * 60), 2, RoundingMode.HALF_UP);
            return Money.of(charge);
        }
        long billedMinutes = Math.max(window.calculateDurationMinutes(), policy.getMinimumDurationMinutes());
        RoundingMode rounding = switch (policy.getRoundingMode()) {
            case FLOOR -> RoundingMode.FLOOR;
            case HALF_UP -> RoundingMode.HALF_UP;
            case CEILING -> RoundingMode.CEILING;
            case PRORATED -> throw new IllegalStateException("PRORATED must be calculated by duration");
        };
        BigDecimal billedBlocks = BigDecimal.valueOf(billedMinutes)
                .divide(BigDecimal.valueOf(policy.getUnitDurationMinutes()), 0, rounding);
        return Money.of(billedBlocks.multiply(policy.getRatePerUnit()));
    }
}
