package com.multiindustry.platform.modules.configuration.strategy;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import org.springframework.stereotype.Component;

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
        // TODO: Lấy actualMinutes từ window.getDurationMinutes()
        // TODO: Áp dụng minimumDurationMinutes: billedMinutes = max(actualMinutes, minimumDurationMinutes)
        // TODO: Tính số block theo roundingMode (CEILING / FLOOR / HALF_UP)
        // TODO: Nhân số block với policy.getRatePerUnit() bằng BigDecimal
        // TODO: Trả về đối tượng Money chuẩn xác
        return null;
    }
}
