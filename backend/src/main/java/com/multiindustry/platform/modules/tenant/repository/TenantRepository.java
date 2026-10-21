package com.multiindustry.platform.modules.tenant.repository;

import com.multiindustry.platform.modules.tenant.domain.Tenant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository quản lý truy vấn dữ liệu Tenant.
 */
@Repository
public interface TenantRepository extends JpaRepository<Tenant, UUID> {

    // TODO: Khai báo findByCode(String code): Optional<Tenant>
    // TODO: Khai báo existsByCode(String code): boolean
}
