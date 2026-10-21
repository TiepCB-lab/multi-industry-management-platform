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
        // TODO: Trả về đơn giá cố định từ PricingPolicy
        return null;
    }
}
