package com.multiindustry.platform.modules.tenant.service;

import com.multiindustry.platform.modules.tenant.domain.Tenant;
import com.multiindustry.platform.modules.tenant.repository.TenantRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Service xử lý nghiệp vụ quản trị Tenant.
 */
@Service
@Transactional
public class TenantService {

    private final TenantRepository tenantRepository;

    public TenantService(TenantRepository tenantRepository) {
        this.tenantRepository = tenantRepository;
    }

    // TODO: Triển khai createTenant(CreateTenantDto dto)
    // TODO: Triển khai getTenantById(UUID id)
    // TODO: Triển khai updateTenantStatus(UUID id, TenantStatus status)
}
