package com.multiindustry.platform.modules.payment.repository;

import com.multiindustry.platform.modules.payment.domain.PaymentRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn bản ghi thanh toán.
 */
@Repository
public interface PaymentRecordRepository extends JpaRepository<PaymentRecord, UUID> {

    // TODO: Khai báo findByTenantIdAndIdempotencyKey(UUID tenantId, String idempotencyKey): Optional<PaymentRecord>
    // TODO: Khai báo findByOrderId(UUID orderId): Optional<PaymentRecord>
}
