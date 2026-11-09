package com.multiindustry.platform.modules.configuration.strategy;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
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
        if (window == null || !window.isClosed()) {
            throw new IllegalArgumentException("Khoảng thời gian tính cước phải có điểm kết thúc");
        }
        if (policy == null || policy.getRatePerUnit() == null || policy.getRatePerUnit().signum() < 0
                || policy.getUnitDurationMinutes() <= 0 || policy.getMinimumDurationMinutes() < 0
                || policy.getRoundingMode() == null || policy.getStrategyType() != PricingStrategyType.TIME_BASED) {
            throw new IllegalArgumentException("Chính sách giá theo thời gian không hợp lệ");
        }

        long billedMinutes = Math.max(window.calculateDurationMinutes(), policy.getMinimumDurationMinutes());
        RoundingMode rounding = switch (policy.getRoundingMode()) {
            case FLOOR -> RoundingMode.FLOOR;
            case HALF_UP -> RoundingMode.HALF_UP;
            case CEILING -> RoundingMode.CEILING;
        };
        BigDecimal billedBlocks = BigDecimal.valueOf(billedMinutes)
                .divide(BigDecimal.valueOf(policy.getUnitDurationMinutes()), 0, rounding);
        return Money.of(billedBlocks.multiply(policy.getRatePerUnit()));
    }
}
