package com.multiindustry.platform.modules.resource.service;

import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.configuration.repository.TenantConfigurationRepository;
import com.multiindustry.platform.modules.configuration.repository.PricingPolicyRepository;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import com.multiindustry.platform.modules.configuration.validator.ConfigurationValidator;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.dto.ResourceRequest;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.session.domain.SessionStatus;
import com.multiindustry.platform.modules.session.repository.SessionRepository;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.JdbcTemplate;

@Service
@Transactional
public class ResourceService {
    private final OperationalResourceRepository resources;
    private final BranchRepository branches;
    private final SessionRepository sessions;
    private final OrderRepository orders;
    private final TenantConfigurationRepository configurations;
    private final ConfigurationValidator validator;
    private final IndustryResourcePolicy industryPolicy;
    private final PricingPolicyRepository policies;
    private final JdbcTemplate db;

    public ResourceService(OperationalResourceRepository resources, BranchRepository branches,
                           SessionRepository sessions, OrderRepository orders, TenantConfigurationRepository configurations,
                           ConfigurationValidator validator, IndustryResourcePolicy industryPolicy, PricingPolicyRepository policies, JdbcTemplate db) {
        this.resources = resources;
        this.branches = branches;
        this.sessions = sessions;
        this.orders = orders;
        this.configurations = configurations;
        this.validator = validator;
        this.industryPolicy = industryPolicy;
        this.policies = policies;
        this.db = db;
    }

    @Transactional(readOnly = true)
    public List<OperationalResource> list(TenantContext context, UUID branchId) {
        requireBranch(context, branchId);
        return resources.findAllByTenantIdAndBranchId(context.tenantId(), branchId);
    }

    @Transactional(readOnly = true)
    public OperationalResource get(TenantContext context, UUID id) {
        OperationalResource resource = resources.findByIdAndTenantId(id, context.tenantId())
                .orElseThrow(ResourceService::notFound);
        requireAccess(context, resource.getBranchId());
        return resource;
    }

    public OperationalResource create(TenantContext context, ResourceRequest request) {
        requireBranch(context, request.branchId());
        industryPolicy.requireAllowed(context.tenantId(), request.resourceType());
        if (request.status() != ResourceStatus.AVAILABLE) {
            throw new IllegalStateTransitionException("Bàn/phòng mới phải có trạng thái AVAILABLE");
        }
        checkCode(context.tenantId(), request.branchId(), request.code().trim(), null);
        OperationalResource resource = new OperationalResource(context.tenantId(), request.branchId(),
                request.code().trim(), request.name().trim(), request.resourceType());
        resource.setCapacity(request.capacity());
        applyPolicy(context, request, resource);
        return resources.saveAndFlush(resource);
    }

    public OperationalResource update(TenantContext context, UUID id, ResourceRequest request) {
        OperationalResource resource = locked(context, id);
        if (!resource.getBranchId().equals(request.branchId())) {
            throw new IllegalStateTransitionException("Không thể chuyển bàn/phòng sang chi nhánh khác");
        }
        requireIdle(resource);
        industryPolicy.requireAllowed(context.tenantId(), request.resourceType());
        validateTransition(resource.getStatus(), request.status());
        if (resource.getStatus() != request.status()) {
            String event;
            if (resource.getStatus() == ResourceStatus.MAINTENANCE) {
                event = "SET_AVAILABLE";
            } else if (resource.getStatus() == ResourceStatus.RESERVED) {
                event = "CANCEL_RESERVATION";
            } else if (request.status() == ResourceStatus.MAINTENANCE) {
                event = "SET_MAINTENANCE";
            } else {
                event = "RESERVE_RESOURCE";
            }
            String snapshot = configurations.findByTenantIdAndStatus(context.tenantId(), "ACTIVE")
                    .map(config -> config.getSchemaData()).orElse(null);
            if (!validator.permits(snapshot, event)) throw new IllegalStateTransitionException("Quy tắc bàn/phòng không cho phép thao tác");
        }
        checkCode(context.tenantId(), resource.getBranchId(), request.code().trim(), id);
        resource.setCode(request.code().trim());
        resource.setName(request.name().trim());
        resource.setResourceType(request.resourceType());
        resource.setCapacity(request.capacity());
        resource.setStatus(request.status());
        applyPolicy(context, request, resource);
        resource.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return resources.saveAndFlush(resource);
    }

    public void delete(TenantContext context, UUID id) {
        var branchesForResource = db.query("SELECT branch_id FROM operational_resources WHERE id=? AND tenant_id=?", (rs, row) -> rs.getObject(1, UUID.class), id, context.tenantId());
        UUID branchId = branchesForResource.stream().findFirst().orElseThrow(ResourceService::notFound);
        requireAccess(context, branchId);
        var lockedBranches = db.query("SELECT id FROM branches WHERE id=? AND tenant_id=? FOR UPDATE", (rs, row) -> rs.getObject(1, UUID.class), branchId, context.tenantId());
        if (lockedBranches.isEmpty()) throw notFound();
        OperationalResource resource = locked(context, id);
        requireIdle(resource);
        if (sessions.existsByResourceId(id) || orders.existsByResourceId(id)) {
            throw new IllegalStateTransitionException("Không thể xóa bàn/phòng đã có lịch sử phiên hoặc đơn hàng");
        }
        if (resource.getZoneId() != null) {
            db.update("""
                UPDATE resource_floor_plans SET items=COALESCE((SELECT jsonb_agg(item) FROM jsonb_array_elements(items) item
                    WHERE item->>'resourceId' IS DISTINCT FROM ?), '[]'::jsonb),
                    version=version+1, updated_at=CURRENT_TIMESTAMP, updated_by=?
                WHERE tenant_id=? AND branch_id=? AND zone_id=?
                """, id.toString(), context.userId(), context.tenantId(), branchId, resource.getZoneId());
        }
        resources.delete(resource);
        resources.flush();
    }

    private OperationalResource locked(TenantContext context, UUID id) {
        OperationalResource resource = resources.findByIdAndTenantIdForUpdate(id, context.tenantId())
                .orElseThrow(ResourceService::notFound);
        requireAccess(context, resource.getBranchId());
        return resource;
    }

    private void applyPolicy(TenantContext context, ResourceRequest request, OperationalResource resource) {
        if (request.pricingPolicyId() == null) return;
        if (request.resourceType() == ResourceType.TABLE_FNB) {
            throw new IllegalStateTransitionException("Bàn ăn không sử dụng bảng giá thời gian");
        }
        policies.findByIdAndTenantId(request.pricingPolicyId(), context.tenantId())
                .filter(policy -> policy.isActive() && policy.getStrategyType() == PricingStrategyType.TIME_BASED)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bảng giá thời gian đang hoạt động"));
        resource.setPricingPolicyId(request.pricingPolicyId());
    }

    private void requireBranch(TenantContext context, UUID branchId) {
        requireAccess(context, branchId);
        if (branches.findByIdAndTenantId(branchId, context.tenantId()).isEmpty()) {
            throw notFound();
        }
    }

    private static void requireAccess(TenantContext context, UUID branchId) {
        if (context.tenantId() == null || !context.isBranchAccessible(branchId)) {
            throw notFound();
        }
    }

    private void requireIdle(OperationalResource resource) {
        if (resource.getStatus() == ResourceStatus.OCCUPIED || resource.getCurrentSessionId() != null ||
                sessions.existsByResourceIdAndStatus(resource.getId(), SessionStatus.ACTIVE) ||
                orders.existsByResourceIdAndStatusIn(resource.getId(), List.of(OrderStatus.OPEN, OrderStatus.PENDING_PAYMENT))) {
            throw new IllegalStateTransitionException("Bàn/phòng đang phục vụ, không thể thay đổi hoặc xóa");
        }
    }

    private static void validateTransition(ResourceStatus current, ResourceStatus requested) {
        if (requested == ResourceStatus.OCCUPIED ||
                (current != requested && current != ResourceStatus.AVAILABLE && requested != ResourceStatus.AVAILABLE)) {
            throw new IllegalStateTransitionException("Chuyển trạng thái bàn/phòng không hợp lệ");
        }
    }

    private void checkCode(UUID tenantId, UUID branchId, String code, UUID id) {
        boolean duplicate = resources.findByTenantIdAndBranchIdAndCode(tenantId, branchId, code)
                .filter(existing -> !existing.getId().equals(id)).isPresent();
        if (duplicate) {
            throw new DuplicateCodeException("Mã bàn/phòng đã tồn tại trong chi nhánh");
        }
    }

    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("Không tìm thấy bàn/phòng hoặc chi nhánh");
    }
}
