package com.multiindustry.platform.modules.order.repository;

import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn dữ liệu đơn hàng.
 */
@Repository
public interface OrderRepository extends JpaRepository<Order, UUID> {

    Optional<Order> findByIdAndTenantId(UUID id, UUID tenantId);

    List<Order> findAllByTenantIdAndBranchIdOrderByCreatedAtDesc(UUID tenantId, UUID branchId);

    List<Order> findAllByTenantIdAndBranchIdAndStatusOrderByCreatedAtDesc(UUID tenantId, UUID branchId, OrderStatus status);

    Optional<Order> findBySessionId(UUID sessionId);

    @EntityGraph(attributePaths = "items")
    List<Order> findByTenantIdAndBranchIdOrderByCreatedAtDesc(UUID tenantId, UUID branchId);

    @EntityGraph(attributePaths = "items")
    List<Order> findByTenantIdAndBranchIdAndStatusOrderByCreatedAtDesc(UUID tenantId, UUID branchId, OrderStatus status);

    boolean existsByResourceId(UUID resourceId);

    boolean existsByResourceIdAndStatusIn(UUID resourceId, Collection<OrderStatus> statuses);

    // Khóa bi quan khi thực hiện thanh toán
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id AND o.tenantId = :tenantId")
    Optional<Order> findByIdAndTenantIdForUpdate(@Param("id") UUID id, @Param("tenantId") UUID tenantId);
}
