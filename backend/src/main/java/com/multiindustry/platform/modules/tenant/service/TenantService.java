package com.multiindustry.platform.modules.tenant.service;

import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.modules.tenant.domain.Tenant;
import com.multiindustry.platform.modules.tenant.domain.TenantStatus;
import com.multiindustry.platform.modules.tenant.domain.IndustryType;
import com.multiindustry.platform.modules.tenant.dto.TenantRequest;
import com.multiindustry.platform.modules.tenant.repository.TenantRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class TenantService {
    private final TenantRepository tenants;

    public TenantService(TenantRepository tenants) {
        this.tenants = tenants;
    }

    public Tenant create(TenantRequest request) {
        if (request.industryType() == IndustryType.ENTERTAINMENT) {
            throw new BusinessRuleException("Cần chọn ngành bi-a hoặc karaoke cụ thể");
        }
        String code = request.code().trim();
        if (tenants.existsByCode(code)) {
            throw new DuplicateCodeException("Mã doanh nghiệp đã tồn tại");
        }
        Tenant tenant = Tenant.builder().code(code).name(request.name().trim())
                .industryType(request.industryType()).status(TenantStatus.ACTIVE).build();
        return tenants.saveAndFlush(tenant);
    }

    @Transactional(readOnly = true)
    public Tenant get(UUID id) {
        return tenants.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy doanh nghiệp"));
    }

    public Tenant updateStatus(UUID id, TenantStatus status) {
        Tenant tenant = get(id);
        tenant.setStatus(status);
        return tenants.save(tenant);
    }
}
