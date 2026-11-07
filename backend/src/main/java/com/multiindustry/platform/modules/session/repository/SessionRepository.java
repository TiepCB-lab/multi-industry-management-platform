package com.multiindustry.platform.modules.session.repository;

import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.domain.SessionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn dữ liệu phiên sử dụng dịch vụ giải trí.
 */
@Repository
public interface SessionRepository extends JpaRepository<Session, UUID> {

    Optional<Session> findByIdAndTenantId(UUID id, UUID tenantId);

    Optional<Session> findByResourceIdAndStatus(UUID resourceId, SessionStatus status);

    Optional<Session> findByOrderId(UUID orderId);

    boolean existsByResourceId(UUID resourceId);

    boolean existsByResourceIdAndStatus(UUID resourceId, SessionStatus status);
}
