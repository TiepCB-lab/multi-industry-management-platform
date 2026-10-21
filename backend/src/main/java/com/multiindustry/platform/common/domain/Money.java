package com.multiindustry.platform.common.domain;

import java.io.Serializable;
import java.math.BigDecimal;
import java.util.Currency;

/**
 * Value Object đại diện cho số tiền trong hệ thống.
 * Đảm bảo tính toán bất biến (Immutable), không dùng số thực, làm tròn theo chuẩn ngân hàng.
 */
public record Money(BigDecimal amount, Currency currency) implements Serializable {

    // TODO: Định nghĩa hằng số tiền tệ mặc định (VND)
    // TODO: Thêm hàm khởi tạo chuẩn hóa BigDecimal scale 2, RoundingMode.HALF_UP
    // TODO: Khai báo phương thức plus(Money other)
    // TODO: Khai báo phương thức minus(Money other)
    // TODO: Khai báo phương thức multiply(BigDecimal factor)
    // TODO: Khai báo phương thức isGreaterThanOrEqual(Money other)
    // TODO: Khai báo phương thức tĩnh Money.zero() hoặc Money.of(BigDecimal)
}
