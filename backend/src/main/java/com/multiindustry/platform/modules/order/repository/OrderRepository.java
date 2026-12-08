package com.multiindustry.platform.modules.order.repository;

import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;

/**
 * Repository truy vấn dữ liệu đơn hàng.
 */
@Repository
public interface OrderRepository extends JpaRepository<Order, UUID> {

    Optional<Order> findByIdAndTenantId(UUID id, UUID tenantId);

    List<Order> findAllByTenantIdAndBranchIdOrderByCreatedAtDesc(UUID tenantId, UUID branchId);

    List<Order> findAllByTenantIdAndBranchIdAndStatusOrderByCreatedAtDesc(UUID tenantId, UUID branchId, OrderStatus status);

    @Query("""
            SELECT o FROM Order o
            WHERE o.tenantId = :tenantId
              AND o.branchId = :branchId
              AND o.status IN :statuses
              AND o.createdAt >= :fromTs
              AND o.createdAt < :toTs
              AND (:orderNumberPattern = '' OR LOWER(o.orderNumber) LIKE :orderNumberPattern)
            ORDER BY o.createdAt DESC
            """)
    List<Order> findFiltered(
            @Param("tenantId") UUID tenantId,
            @Param("branchId") UUID branchId,
            @Param("statuses") Collection<OrderStatus> statuses,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs,
            @Param("orderNumberPattern") String orderNumberPattern,
            Pageable pageable);

    Optional<Order> findBySessionId(UUID sessionId);

    boolean existsByResourceId(UUID resourceId);

    boolean existsByResourceIdAndStatusIn(UUID resourceId, Collection<OrderStatus> statuses);

    // Khóa bi quan khi thực hiện thanh toán
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id AND o.tenantId = :tenantId")
    Optional<Order> findByIdAndTenantIdForUpdate(@Param("id") UUID id, @Param("tenantId") UUID tenantId);
}
