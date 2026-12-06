package com.multiindustry.platform.modules.resource.web;

import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/resources")
public class ResourceZoneAssignmentController {
    private final JdbcTemplate db;
    private final OperationalResourceRepository resources;
    public ResourceZoneAssignmentController(JdbcTemplate db, OperationalResourceRepository resources) {
        this.db = db;
        this.resources = resources;
    }
    public record Assignment(UUID zoneId, @NotNull Long version) { }

    @PutMapping("/{resourceId}/zone")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    @Transactional
    public OperationalResource assign(@PathVariable UUID resourceId, @Valid @RequestBody Assignment request) {
        TenantContext context = TenantContextHolder.getContext().filter(value -> value.tenantId() != null).orElseThrow(ResourceZoneAssignmentController::notFound);
        var matches = db.query("SELECT branch_id FROM operational_resources WHERE id=? AND tenant_id=?", (rs, row) -> rs.getObject(1, UUID.class), resourceId, context.tenantId());
        UUID branchId = matches.stream().findFirst().orElseThrow(ResourceZoneAssignmentController::notFound);
        if (!context.isBranchAccessible(branchId)) throw notFound();
        var branches = db.query("SELECT id FROM branches WHERE id=? AND tenant_id=? FOR UPDATE", (rs, row) -> rs.getObject(1, UUID.class), branchId, context.tenantId());
        if (branches.isEmpty()) throw notFound();
        OperationalResource resource = resources.findByIdAndTenantIdForUpdate(resourceId, context.tenantId()).orElseThrow(ResourceZoneAssignmentController::notFound);
        if (!resource.getVersion().equals(request.version())) throw new IllegalStateTransitionException("Dữ liệu đã thay đổi; vui lòng tải lại");
        if (request.zoneId() != null) {
            Integer count = db.queryForObject("SELECT count(*) FROM resource_zones WHERE id=? AND tenant_id=? AND branch_id=?", Integer.class, request.zoneId(), context.tenantId(), branchId);
            if (count == null || count == 0) throw notFound();
        }
        if (!java.util.Objects.equals(resource.getZoneId(), request.zoneId())) {
            if (resource.getZoneId() != null) {
                db.update("""
                    UPDATE resource_floor_plans
                    SET items=COALESCE((SELECT jsonb_agg(item) FROM jsonb_array_elements(items) item
                        WHERE item->>'resourceId' IS DISTINCT FROM ?), '[]'::jsonb),
                        version=version+1, updated_at=CURRENT_TIMESTAMP, updated_by=?
                    WHERE tenant_id=? AND branch_id=? AND zone_id=?
                    """, resourceId.toString(), context.userId(), context.tenantId(), branchId, resource.getZoneId());
            }
            resource.setZoneId(request.zoneId());
            resources.saveAndFlush(resource);
        }
        return resource;
    }
    private static ResourceNotFoundException notFound() { return new ResourceNotFoundException("Không tìm thấy bàn/phòng hoặc khu vực"); }
}
