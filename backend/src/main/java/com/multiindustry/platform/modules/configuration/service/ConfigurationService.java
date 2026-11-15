package com.multiindustry.platform.modules.configuration.service;

import com.multiindustry.platform.modules.configuration.domain.TenantConfiguration;
import com.multiindustry.platform.modules.configuration.repository.TenantConfigurationRepository;
import com.multiindustry.platform.modules.configuration.validator.ConfigurationValidator;
import com.multiindustry.platform.modules.resource.service.IndustryResourcePolicy;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import jakarta.persistence.EntityManager;
import com.multiindustry.platform.modules.configuration.repository.PricingPolicyRepository;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import tools.jackson.databind.json.JsonMapper;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Service quản lý vòng đời cấu hình, nạp mẫu ngành (template) và kích hoạt nguyên tử bản cấu hình ACTIVE.
 */
@Service
@Transactional
public class ConfigurationService {

    private static final String ACTIVE = "ACTIVE";
    private final TenantConfigurationRepository configRepository;
    private final ConfigurationValidator validator;
    private final EntityManager entityManager;
    private final PricingPolicyRepository policies;
    private final IndustryResourcePolicy industryPolicy;
    private final JsonMapper json = JsonMapper.builder().build();

    public ConfigurationService(TenantConfigurationRepository configRepository, ConfigurationValidator validator, EntityManager entityManager, PricingPolicyRepository policies, IndustryResourcePolicy industryPolicy) {
        this.configRepository = configRepository;
        this.validator = validator;
        this.entityManager = entityManager;
        this.policies = policies;
        this.industryPolicy = industryPolicy;
    }

    @Transactional(readOnly = true)
    public TenantConfiguration getActiveConfiguration(UUID tenantId) {
        return configRepository.findByTenantIdAndStatus(tenantId, ACTIVE).orElseThrow(ConfigurationService::notFound);
    }

    public TenantConfiguration createDraft(UUID tenantId, String version, String schemaData) {
        if (version == null || !version.matches("v\\d+\\.\\d+(?:\\.\\d+)?") || version.length() > 20) {
            throw new BusinessRuleException("Phiên bản không hợp lệ");
        }
        validator.validateIndustry(schemaData, industryPolicy.allowedType(tenantId));
        TenantConfiguration config = new TenantConfiguration();
        config.setTenantId(tenantId);
        config.setVersion(version);
        config.setSchemaData(schemaData);
        return configRepository.save(config);
    }

    public TenantConfiguration activateConfiguration(UUID tenantId, UUID configId, String username, String expectedActiveId) {
        lockTenant(tenantId);
        if (expectedActiveId != null) {
            String actual = configRepository.findByTenantIdAndStatus(tenantId, ACTIVE)
                    .map(current -> current.getId().toString()).orElse("none");
            if (!actual.equals(expectedActiveId)) {
                throw new IllegalStateTransitionException("Cấu hình đã thay đổi; hãy tải lại trước khi kích hoạt");
            }
        }
        TenantConfiguration config = configRepository.findByIdAndTenantId(configId, tenantId).orElseThrow(ConfigurationService::notFound);
        if (!"DRAFT".equals(config.getStatus())) throw new IllegalStateTransitionException("Chỉ kích hoạt bản nháp");
        return activate(tenantId, config, username);
    }

    public TenantConfiguration rollbackConfiguration(UUID tenantId, String version, String username) {
        lockTenant(tenantId);
        TenantConfiguration config = configRepository.findByTenantIdAndVersion(tenantId, version).orElseThrow(ConfigurationService::notFound);
        if (!"ARCHIVED".equals(config.getStatus())) throw new IllegalStateTransitionException("Chỉ khôi phục bản đã lưu trữ");
        return activate(tenantId, config, username);
    }

    private TenantConfiguration activate(UUID tenantId, TenantConfiguration config, String username) {
        validator.validateIndustry(config.getSchemaData(), industryPolicy.allowedType(tenantId));
        for (var resource : json.readTree(config.getSchemaData()).path("resourceTypes")) {
            if (resource.path("supportsSession").asBoolean()) {
                UUID policyId = UUID.fromString(resource.path("defaultPricingPolicyId").asText());
                var policy = policies.findByIdAndTenantId(policyId, tenantId).orElseThrow(() -> new BusinessRuleException("Không tìm thấy bảng giá"));
                if (!policy.isActive() || policy.getStrategyType() != PricingStrategyType.TIME_BASED
                        || policy.getRatePerUnit() == null || policy.getRatePerUnit().signum() < 0
                        || policy.getUnitDurationMinutes() <= 0 || policy.getMinimumDurationMinutes() < 0 || policy.getRoundingMode() == null) {
                    throw new BusinessRuleException("Bảng giá phải hoạt động và tính theo thời gian");
                }
            }
        }
        configRepository.findByTenantIdAndStatus(tenantId, ACTIVE).ifPresent(current -> {
            current.setStatus("ARCHIVED");
            configRepository.saveAndFlush(current);
        });
        config.setStatus(ACTIVE);
        config.setActivatedBy(username);
        config.setActivatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return configRepository.saveAndFlush(config);
    }

    private void lockTenant(UUID tenantId) {
        if (entityManager.createNativeQuery("select id from tenants where id = :id for update")
                .setParameter("id", tenantId).getResultList().isEmpty()) throw notFound();
    }

    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("Không tìm thấy cấu hình");
    }
}
