package com.multiindustry.platform.modules.identity.repository;

import com.multiindustry.platform.modules.identity.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;

/**
 * Repository truy vấn dữ liệu Người dùng.
 */
@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByUsername(String username);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedByUsername(String username);

    Optional<User> findByIdAndTenantId(UUID id, UUID tenantId);

    boolean existsByUsername(String username);

}
