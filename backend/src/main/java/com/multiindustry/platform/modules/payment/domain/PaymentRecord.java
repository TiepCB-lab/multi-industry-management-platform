package com.multiindustry.platform.modules.payment.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể Bản ghi thanh toán mô phỏng (PaymentRecord) - Lưu vết hạch toán đơn hàng và chống trùng lặp.
 */
@Entity
@Table(name = "payment_records")
public class PaymentRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo tenantId (UUID, NOT NULL)
    // TODO: Khai báo orderId (UUID, NOT NULL)
    // TODO: Khai báo idempotencyKey (VARCHAR 100, UNIQUE trong Tenant, NOT NULL)
    // TODO: Khai báo paymentMethod (EnumType.STRING, NOT NULL)
    // TODO: Khai báo amountPaid (NUMERIC 15,2, NOT NULL)
    // TODO: Khai báo paymentStatus (EnumType.STRING, DEFAULT SUCCESS)
    // TODO: Khai báo transactionReference (VARCHAR 100, NOT NULL)
    // TODO: Khai báo recordedAt (TIMESTAMPTZ, NOT NULL)
    // TODO: Khai báo recordedBy (VARCHAR 100)
    // TODO: Khai báo các hàm getter, setter, constructor
}
