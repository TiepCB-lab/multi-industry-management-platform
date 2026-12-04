package com.multiindustry.platform.modules.identity.repository;

import com.multiindustry.platform.modules.identity.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.List;
import java.util.UUID;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Repository truy vấn dữ liệu Người dùng.
 */
@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    Optional<User> findByUsername(String username);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedByUsername(String username);

    Optional<User> findByIdAndTenantId(UUID id, UUID tenantId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findLockedByIdAndTenantId(UUID id, UUID tenantId);

    @Query(value = "SELECT ub.branch_id FROM user_branches ub JOIN branches b ON b.id = ub.branch_id WHERE ub.user_id = :userId AND b.tenant_id = :tenantId AND b.is_active = TRUE ORDER BY ub.branch_id", nativeQuery = true)
    List<UUID> findTenantBranchIds(@Param("userId") UUID userId, @Param("tenantId") UUID tenantId);

    @Query(value = "SELECT EXISTS (SELECT 1 FROM employee_profiles WHERE user_id=:userId AND tenant_id=:tenantId)", nativeQuery = true)
    boolean hasEmployeeProfile(@Param("userId") UUID userId, @Param("tenantId") UUID tenantId);

    boolean existsByUsername(String username);

    List<User> findAllByTenantId(UUID tenantId);

}
