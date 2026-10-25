package com.multiindustry.platform.modules.tenant.repository;

import com.multiindustry.platform.modules.tenant.domain.Branch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository quản lý truy vấn dữ liệu Chi nhánh (Branch).
 */
@Repository
public interface BranchRepository extends JpaRepository<Branch, UUID> {

    List<Branch> findAllByTenantId(UUID tenantId);

    Optional<Branch> findByIdAndTenantId(UUID id, UUID tenantId);

    Optional<Branch> findByTenantIdAndCode(UUID tenantId, String code);

}
