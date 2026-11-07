package com.multiindustry.platform.modules.resource.repository;

import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn dữ liệu tài nguyên bàn/phòng.
 */
@Repository
public interface OperationalResourceRepository extends JpaRepository<OperationalResource, UUID> {

    List<OperationalResource> findAllByTenantIdAndBranchId(UUID tenantId, UUID branchId);

    Optional<OperationalResource> findByIdAndTenantId(UUID id, UUID tenantId);

    Optional<OperationalResource> findByTenantIdAndBranchIdAndCode(UUID tenantId, UUID branchId, String code);

    // Khóa bi quan chống Race Condition khi 2 thu ngân cùng bấm mở bàn
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM OperationalResource r WHERE r.id = :id AND r.tenantId = :tenantId")
    Optional<OperationalResource> findByIdAndTenantIdForUpdate(@Param("id") UUID id, @Param("tenantId") UUID tenantId);
}
