package com.multiindustry.platform.modules.configuration.strategy;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import org.springframework.stereotype.Component;

/**
 * Hiện thực chiến lược giá cố định (FIXED_PRICE) cho các mặt hàng bán đứt.
 */
@Component
public class FixedPriceStrategy implements PricingStrategy {

    @Override
    public PricingStrategyType getStrategyType() {
        return PricingStrategyType.FIXED_PRICE;
    }

    @Override
    public Money calculate(TimeWindow window, PricingPolicy policy) {
        if (policy == null || policy.getStrategyType() != PricingStrategyType.FIXED_PRICE
                || policy.getRatePerUnit() == null || policy.getRatePerUnit().signum() < 0) {
            throw new IllegalArgumentException("Chính sách giá cố định không hợp lệ");
        }
        return Money.of(policy.getRatePerUnit());
    }
}
