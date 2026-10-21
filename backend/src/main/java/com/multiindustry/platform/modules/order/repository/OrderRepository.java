package com.multiindustry.platform.modules.order.repository;

import com.multiindustry.platform.modules.order.domain.Order;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn dữ liệu đơn hàng.
 */
@Repository
public interface OrderRepository extends JpaRepository<Order, UUID> {

    // TODO: Khai báo findByIdAndTenantId(UUID id, UUID tenantId): Optional<Order>
    // TODO: Khai báo findBySessionId(UUID sessionId): Optional<Order>

    // Khóa bi quan khi thực hiện thanh toán
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id AND o.tenantId = :tenantId")
    Optional<Order> findByIdAndTenantIdForUpdate(@Param("id") UUID id, @Param("tenantId") UUID tenantId);
}
