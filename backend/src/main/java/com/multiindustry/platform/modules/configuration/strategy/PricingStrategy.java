package com.multiindustry.platform.modules.configuration.strategy;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;

/**
 * Interface cho chiến lược tính giá (Strategy Pattern).
 */
public interface PricingStrategy {

    // TODO: Khai báo getStrategyType(): PricingStrategyType
    PricingStrategyType getStrategyType();

    // TODO: Khai báo calculate(TimeWindow window, PricingPolicy policy): Money
    Money calculate(TimeWindow window, PricingPolicy policy);
}
