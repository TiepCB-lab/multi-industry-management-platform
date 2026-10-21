package com.multiindustry.platform.modules.identity.repository;

import com.multiindustry.platform.modules.identity.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn dữ liệu Người dùng.
 */
@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    // TODO: Khai báo findByUsername(String username): Optional<User>
    // TODO: Khai báo findByIdAndTenantId(UUID id, UUID tenantId): Optional<User>
    // TODO: Khai báo existsByUsername(String username): boolean
}
