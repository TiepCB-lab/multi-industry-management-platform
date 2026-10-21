package com.multiindustry.platform.modules.configuration.service;

import com.multiindustry.platform.modules.configuration.domain.TenantConfiguration;
import com.multiindustry.platform.modules.configuration.repository.TenantConfigurationRepository;
import com.multiindustry.platform.modules.configuration.validator.ConfigurationValidator;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Service quản lý vòng đời cấu hình, nạp mẫu ngành (template) và kích hoạt nguyên tử bản cấu hình ACTIVE.
 */
@Service
@Transactional
public class ConfigurationService {

    private final TenantConfigurationRepository configRepository;
    private final ConfigurationValidator validator;

    public ConfigurationService(TenantConfigurationRepository configRepository, ConfigurationValidator validator) {
        this.configRepository = configRepository;
        this.validator = validator;
    }

    // TODO: Triển khai getActiveConfiguration(UUID tenantId): TenantConfiguration
    // TODO: Triển khai activateConfiguration(UUID tenantId, UUID configId, String username)
    // TODO: Triển khai rollbackConfiguration(UUID tenantId, String targetVersion)
}
