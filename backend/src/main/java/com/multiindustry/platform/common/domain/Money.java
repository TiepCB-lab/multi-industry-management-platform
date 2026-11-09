package com.multiindustry.platform.common.domain;

import java.io.Serializable;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Currency;
import java.util.Objects;

/**
 * Value Object đại diện cho số tiền trong hệ thống.
 * Đảm bảo tính toán bất biến (Immutable), không dùng số thực, làm tròn theo
 * chuẩn ngân hàng.
 */
public record Money(BigDecimal amount, Currency currency) implements Serializable {

    private static final String MONEY_NOT_NULL = "other money không được null";

    public static final Currency VND = Currency.getInstance("VND");

    public Money {
        amount = (amount != null ? amount : BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        currency = currency != null ? currency : VND;
    }

    public static Money of(BigDecimal amount) {
        return new Money(amount, VND);
    }

    public static Money zero() {
        return new Money(BigDecimal.ZERO, VND);
    }

    public Money plus(Money other) {
        Objects.requireNonNull(other, MONEY_NOT_NULL);
        return new Money(this.amount.add(other.amount), this.currency);
    }

    public Money minus(Money other) {
        Objects.requireNonNull(other, MONEY_NOT_NULL);
        return new Money(this.amount.subtract(other.amount), this.currency);
    }

    public Money multiply(BigDecimal factor) {
        Objects.requireNonNull(factor, "factor không được null");
        return new Money(this.amount.multiply(factor), this.currency);
    }

    public boolean isGreaterThanOrEqual(Money other) {
        Objects.requireNonNull(other, MONEY_NOT_NULL);
        return this.amount.compareTo(other.amount) >= 0;
    }
}
