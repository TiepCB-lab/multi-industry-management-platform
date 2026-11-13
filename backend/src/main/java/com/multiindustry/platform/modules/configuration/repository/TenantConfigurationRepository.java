package com.multiindustry.platform.modules.configuration.repository;

import com.multiindustry.platform.modules.configuration.domain.TenantConfiguration;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TenantConfigurationRepository extends JpaRepository<TenantConfiguration, UUID> {
    Optional<TenantConfiguration> findByTenantIdAndStatus(UUID tenantId, String status);
    Optional<TenantConfiguration> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<TenantConfiguration> findByTenantIdAndVersion(UUID tenantId, String version);
}
