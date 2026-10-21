package com.multiindustry.platform.modules.configuration.repository;

import com.multiindustry.platform.modules.configuration.domain.TenantConfiguration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn cấu hình runtime của Tenant.
 */
@Repository
public interface TenantConfigurationRepository extends JpaRepository<TenantConfiguration, UUID> {

    // TODO: Khai báo findByTenantIdAndStatus(UUID tenantId, String status): Optional<TenantConfiguration>
    // TODO: Khai báo findTopByTenantIdOrderByVersionDesc(UUID tenantId): Optional<TenantConfiguration>
}
