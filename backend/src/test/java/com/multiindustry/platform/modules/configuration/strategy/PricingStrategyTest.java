package com.multiindustry.platform.modules.configuration.strategy;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import com.multiindustry.platform.modules.configuration.domain.RoundingModeType;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class PricingStrategyTest {
    private static final OffsetDateTime START = OffsetDateTime.of(2026, 1, 1, 12, 0, 0, 0, ZoneOffset.UTC);
    private final TimeBasedPricingStrategy timePricing = new TimeBasedPricingStrategy();

    private PricingPolicy policy(RoundingModeType rounding, int minimum) {
        PricingPolicy policy = new PricingPolicy(UUID.randomUUID(), "Bàn", PricingStrategyType.TIME_BASED,
                new BigDecimal("60000.00"));
        policy.setUnitDurationMinutes(60);
        policy.setMinimumDurationMinutes(minimum);
        policy.setRoundingMode(rounding);
        return policy;
    }

    @ParameterizedTest
    @CsvSource({
        "CEILING, 0, 0, 0.00", "CEILING, 0, 15, 60000.00",
        "CEILING, 1, 15, 60000.00", "CEILING, 59, 0, 60000.00",
        "CEILING, 60, 0, 60000.00", "CEILING, 61, 0, 120000.00",
        "CEILING, 75, 15, 120000.00", "FLOOR, 0, 15, 0.00", "FLOOR, 59, 0, 0.00",
        "FLOOR, 60, 0, 60000.00", "FLOOR, 119, 0, 60000.00",
        "HALF_UP, 0, 30, 60000.00", "HALF_UP, 29, 0, 0.00", "HALF_UP, 30, 0, 60000.00",
        "HALF_UP, 89, 0, 60000.00", "HALF_UP, 90, 0, 120000.00"
    })
    void roundsWholeBlocksAfterApplyingMinimum(RoundingModeType rounding, long minutes,
                                                int minimum, String expected) {
        TimeWindow window = new TimeWindow(START, START.plusMinutes(minutes));
        assertEquals(new BigDecimal(expected), timePricing.calculate(window, policy(rounding, minimum)).amount());
    }

    @Test
    void proratesActualSecondsAndRoundsOnlyTheMoney() {
        PricingPolicy hourly = policy(RoundingModeType.PRORATED, 0);
        assertEquals(new BigDecimal("5000.00"), timePricing.calculate(new TimeWindow(START, START.plusMinutes(5)), hourly).amount());
        assertEquals(new BigDecimal("30000.00"), timePricing.calculate(new TimeWindow(START, START.plusMinutes(30)), hourly).amount());
        assertEquals(new BigDecimal("60000.00"), timePricing.calculate(new TimeWindow(START, START.plusHours(1)), hourly).amount());
        assertEquals(new BigDecimal("16.67"), timePricing.calculate(new TimeWindow(START, START.plusSeconds(1)), hourly).amount());
        assertEquals(new BigDecimal("0.00"), timePricing.calculate(new TimeWindow(START, START), hourly).amount());
    }

    @Test
    void usesWholeElapsedMinutesAndExactDecimalRates() {
        PricingPolicy policy = policy(RoundingModeType.CEILING, 0);
        policy.setRatePerUnit(new BigDecimal("12.34"));
        assertEquals(new BigDecimal("12.34"), timePricing.calculate(
                new TimeWindow(START, START.plusMinutes(60).plusSeconds(59)), policy).amount());
        assertEquals(new BigDecimal("24.68"), timePricing.calculate(
                new TimeWindow(START, START.plusMinutes(61)), policy).amount());
        policy.setUnitDurationMinutes(15);
        policy.setMinimumDurationMinutes(30);
        assertEquals(new BigDecimal("24.68"), timePricing.calculate(
                new TimeWindow(START, START.plusMinutes(1)), policy).amount());
    }

    @Test
    void rejectsMissingOrInvalidTimePricingInputs() {
        PricingPolicy policy = policy(RoundingModeType.CEILING, 0);
        TimeWindow closed = new TimeWindow(START, START.plusMinutes(1));
        TimeWindow open = new TimeWindow(START, null);
        assertThrows(IllegalArgumentException.class, () -> timePricing.calculate(null, policy));
        assertThrows(IllegalArgumentException.class, () -> timePricing.calculate(open, policy));
        assertThrows(IllegalArgumentException.class, () -> timePricing.calculate(closed, null));
        policy.setUnitDurationMinutes(0);
        assertThrows(IllegalArgumentException.class, () -> timePricing.calculate(closed, policy));
        policy.setUnitDurationMinutes(60);
        policy.setMinimumDurationMinutes(-1);
        assertThrows(IllegalArgumentException.class, () -> timePricing.calculate(closed, policy));
        policy.setMinimumDurationMinutes(0);
        policy.setRatePerUnit(new BigDecimal("-0.01"));
        assertThrows(IllegalArgumentException.class, () -> timePricing.calculate(closed, policy));
        policy.setRatePerUnit(BigDecimal.ONE);
        policy.setRoundingMode(null);
        assertThrows(IllegalArgumentException.class, () -> timePricing.calculate(closed, policy));
        policy.setRoundingMode(RoundingModeType.CEILING);
        policy.setStrategyType(PricingStrategyType.FIXED_PRICE);
        assertThrows(IllegalArgumentException.class, () -> timePricing.calculate(closed, policy));
    }

    @Test
    void fixedPriceReturnsConfiguredUnitRateAndRejectsInvalidPolicy() {
        FixedPriceStrategy fixed = new FixedPriceStrategy();
        PricingPolicy policy = new PricingPolicy(UUID.randomUUID(), "Nước", PricingStrategyType.FIXED_PRICE,
                new BigDecimal("25000.25"));
        assertEquals(new BigDecimal("25000.25"), fixed.calculate(null, policy).amount());
        assertThrows(IllegalArgumentException.class, () -> fixed.calculate(null, null));
        policy.setStrategyType(PricingStrategyType.TIME_BASED);
        assertThrows(IllegalArgumentException.class, () -> fixed.calculate(null, policy));
    }
}
