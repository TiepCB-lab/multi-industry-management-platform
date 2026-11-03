package com.multiindustry.platform.modules.configuration.strategy;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import com.multiindustry.platform.modules.configuration.domain.RoundingModeType;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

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
        if (policy == null || policy.getRatePerUnit() == null) {
            return Money.zero();
        }

        long actualMinutes = window.calculateDurationMinutes();
        int minimumDurationMinutes = Math.max(1, policy.getMinimumDurationMinutes());
        long billedMinutes = Math.max(actualMinutes, minimumDurationMinutes);

        int unitDurationMinutes = policy.getUnitDurationMinutes() > 0 ? policy.getUnitDurationMinutes() : 60;
        BigDecimal ratePerUnit = policy.getRatePerUnit();

        RoundingModeType roundingModeType = policy.getRoundingMode() != null ? policy.getRoundingMode() : RoundingModeType.CEILING;
        RoundingMode mathRoundingMode;
        switch (roundingModeType) {
            case FLOOR -> mathRoundingMode = RoundingMode.FLOOR;
            case HALF_UP -> mathRoundingMode = RoundingMode.HALF_UP;
            case CEILING -> mathRoundingMode = RoundingMode.CEILING;
            default -> mathRoundingMode = RoundingMode.CEILING;
        }

        // Tỷ lệ thời gian = billedMinutes / unitDurationMinutes
        BigDecimal ratio = BigDecimal.valueOf(billedMinutes)
                .divide(BigDecimal.valueOf(unitDurationMinutes), 6, RoundingMode.HALF_UP);

        BigDecimal finalAmount = ratePerUnit.multiply(ratio).setScale(2, mathRoundingMode);
        return Money.of(finalAmount);
    }
}
