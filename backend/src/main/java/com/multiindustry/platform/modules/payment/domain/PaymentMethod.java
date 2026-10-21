package com.multiindustry.platform.modules.payment.domain;

/**
 * Hình thức thanh toán mô phỏng.
 */
public enum PaymentMethod {
    CASH,      // Tiền mặt
    CARD,      // Thẻ ngân hàng / POS
    TRANSFER   // Chuyển khoản ngân hàng (mô phỏng)
}
