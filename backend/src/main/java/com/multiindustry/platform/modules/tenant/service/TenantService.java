package com.multiindustry.platform.modules.tenant.service;

import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.modules.tenant.domain.Tenant;
import com.multiindustry.platform.modules.tenant.domain.TenantStatus;
import com.multiindustry.platform.modules.tenant.domain.IndustryType;
import com.multiindustry.platform.modules.tenant.dto.TenantRequest;
import com.multiindustry.platform.modules.tenant.repository.TenantRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.JdbcTemplate;

@Service
@Transactional
public class TenantService {
    private final TenantRepository tenants;
    private final JdbcTemplate db;

    public TenantService(TenantRepository tenants, JdbcTemplate db) {
        this.tenants = tenants;
        this.db = db;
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
        try {
            db.queryForObject("SELECT id FROM tenants WHERE id = ? FOR UPDATE", UUID.class, id);
        } catch (org.springframework.dao.EmptyResultDataAccessException ex) {
            throw new ResourceNotFoundException("Không tìm thấy doanh nghiệp");
        }
        Tenant tenant = get(id);
        if (tenant.isSystem()) {
            throw new BusinessRuleException("Không thể thay đổi trạng thái của doanh nghiệp hệ thống");
        }
        if (tenant.getStatus() == TenantStatus.CLOSED || status == TenantStatus.CLOSED) {
            throw new IllegalStateTransitionException("Không hỗ trợ thay đổi trạng thái doanh nghiệp đã đóng");
        }
        if (tenant.getStatus() != TenantStatus.SUSPENDED && status == TenantStatus.SUSPENDED) {
            Integer openOrders = db.queryForObject("SELECT count(*) FROM orders WHERE tenant_id = ? AND status IN ('OPEN','PENDING_PAYMENT')", Integer.class, id);
            Integer activeSessions = db.queryForObject("SELECT count(*) FROM sessions WHERE tenant_id = ? AND status = 'ACTIVE'", Integer.class, id);
            if (openOrders == null || activeSessions == null || openOrders > 0 || activeSessions > 0) {
                throw new IllegalStateTransitionException("Không thể đình chỉ: còn " + openOrders + " đơn chưa hoàn tất và " + activeSessions + " phiên đang sử dụng");
            }
            db.update("UPDATE users SET auth_version = auth_version + 1 WHERE tenant_id = ?", id);
        }
        tenant.setStatus(status);
        return tenants.saveAndFlush(tenant);
    }

    public void lockActive(UUID id) {
        String status = db.queryForObject("SELECT status FROM tenants WHERE id = ? FOR UPDATE", String.class, id);
        if (!"ACTIVE".equals(status)) throw new IllegalStateTransitionException("Doanh nghiệp không hoạt động");
    }
}
