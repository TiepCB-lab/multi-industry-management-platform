package com.multiindustry.platform.modules.session.repository;

import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.domain.SessionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;

/**
 * Repository truy vấn dữ liệu phiên sử dụng dịch vụ giải trí.
 */
@Repository
public interface SessionRepository extends JpaRepository<Session, UUID> {

    Optional<Session> findByIdAndTenantId(UUID id, UUID tenantId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Session s WHERE s.id = :id AND s.tenantId = :tenantId")
    Optional<Session> findByIdAndTenantIdForUpdate(@Param("id") UUID id, @Param("tenantId") UUID tenantId);

    Optional<Session> findByResourceIdAndStatus(UUID resourceId, SessionStatus status);

    Optional<Session> findByOrderId(UUID orderId);

    List<Session> findByTenantIdAndOrderIdOrderByStartTimeAsc(UUID tenantId, UUID orderId);

    long countByOrderId(UUID orderId);

    boolean existsByResourceId(UUID resourceId);

    boolean existsByResourceIdAndStatus(UUID resourceId, SessionStatus status);

    List<Session> findByTenantIdAndBranchIdOrderByStartTimeDesc(UUID tenantId, UUID branchId);

    List<Session> findByTenantIdAndBranchIdAndStatusOrderByStartTimeDesc(UUID tenantId, UUID branchId, SessionStatus status);

    @Query("""
            SELECT s FROM Session s
            WHERE s.tenantId = :tenantId
              AND s.branchId = :branchId
              AND s.status IN :statuses
              AND s.startTime >= :fromTs
              AND s.startTime < :toTs
            ORDER BY s.startTime DESC
            """)
    List<Session> findFiltered(
            @Param("tenantId") UUID tenantId,
            @Param("branchId") UUID branchId,
            @Param("statuses") Collection<SessionStatus> statuses,
            @Param("fromTs") OffsetDateTime fromTs,
            @Param("toTs") OffsetDateTime toTs,
            Pageable pageable);
}
