package com.multiindustry.platform.modules.configuration.strategy;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;

/**
 * Interface cho chiến lược tính giá (Strategy Pattern).
 */
public interface PricingStrategy {

    PricingStrategyType getStrategyType();

    Money calculate(TimeWindow window, PricingPolicy policy);
}
