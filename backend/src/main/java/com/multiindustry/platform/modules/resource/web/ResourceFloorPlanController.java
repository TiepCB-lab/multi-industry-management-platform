package com.multiindustry.platform.modules.resource.web;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.json.JsonMapper;

@RestController
@RequestMapping("/api/v1/branches/{branchId}/floor-plans/{zoneId}")
public class ResourceFloorPlanController {
    private final JdbcTemplate db;
    private final JsonMapper json = JsonMapper.builder().build();
    public ResourceFloorPlanController(JdbcTemplate db) { this.db = db; }

    public record Item(String id, String kind, UUID resourceId, String label, double x, double y,
                       double width, double height, int rotation, String shape) { }
    public record PlanRequest(int width, int height, int schemaVersion, Long version, @NotNull List<@NotNull Item> items) { }
    public record Plan(UUID zoneId, int width, int height, int schemaVersion, long version, tools.jackson.databind.JsonNode items, java.time.OffsetDateTime updatedAt) { }

    @GetMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    @Transactional(readOnly = true)
    public Plan get(@PathVariable UUID branchId, @PathVariable UUID zoneId) {
        TenantContext context = context(branchId);
        return find(context, branchId, zoneId);
    }

    @PutMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    @Transactional
    public Plan save(@PathVariable UUID branchId, @PathVariable UUID zoneId, @Valid @RequestBody PlanRequest request) {
        TenantContext context = context(branchId);
        lockBranchAndZone(context, branchId, zoneId);
        validate(request, context, branchId, zoneId);
        String items = json.writeValueAsString(request.items());
        if (request.version() == null) {
            int inserted = db.update("INSERT INTO resource_floor_plans(tenant_id,branch_id,zone_id,width,height,schema_version,items,updated_by) VALUES (?,?,?,?,?,?,?::jsonb,?) ON CONFLICT DO NOTHING",
                    context.tenantId(), branchId, zoneId, request.width(), request.height(), request.schemaVersion(), items, context.userId());
            if (inserted != 1) throw conflict();
        } else {
            int updated = db.update("UPDATE resource_floor_plans SET width=?,height=?,schema_version=?,items=?::jsonb,version=version+1,updated_at=CURRENT_TIMESTAMP,updated_by=? WHERE tenant_id=? AND branch_id=? AND zone_id=? AND version=?",
                    request.width(), request.height(), request.schemaVersion(), items, context.userId(), context.tenantId(), branchId, zoneId, request.version());
            if (updated != 1) throw conflict();
        }
        return find(context, branchId, zoneId);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    @Transactional
    public void delete(@PathVariable UUID branchId, @PathVariable UUID zoneId, @RequestParam long version) {
        TenantContext context = context(branchId);
        lockBranchAndZone(context, branchId, zoneId);
        if (db.update("DELETE FROM resource_floor_plans WHERE tenant_id=? AND branch_id=? AND zone_id=? AND version=?", context.tenantId(), branchId, zoneId, version) != 1) throw conflict();
    }

    private void validate(PlanRequest plan, TenantContext context, UUID branchId, UUID zoneId) {
        if (plan.width() < 200 || plan.width() > 3000 || plan.height() < 200 || plan.height() > 3000 || plan.schemaVersion() != 1 || plan.items().size() > 150) throw invalid();
        Set<String> ids = new HashSet<>();
        Set<UUID> resourceIds = new HashSet<>();
        for (Item item : plan.items()) {
            if (item.id() == null || item.id().isBlank() || item.id().length() > 100 || !ids.add(item.id()) || item.label() == null || item.label().isBlank() || item.label().length() > 60 || item.kind() == null || item.shape() == null
                    || !Set.of("RESOURCE", "WALL", "ENTRANCE", "COUNTER", "STAIRS", "RESTROOM", "LABEL").contains(item.kind())
                    || !Set.of("RECT", "ROUND").contains(item.shape()) || !Set.of(0, 90, 180, 270).contains(item.rotation())
                    || !Double.isFinite(item.x()) || !Double.isFinite(item.y()) || !Double.isFinite(item.width()) || !Double.isFinite(item.height())
                    || item.x() < 0 || item.y() < 0 || item.width() < 10 || item.height() < 10
                    || item.x() + item.width() > plan.width() || item.y() + item.height() > plan.height()
                    || ("ROUND".equals(item.shape()) && item.width() != item.height())) throw invalid();
            if ("RESOURCE".equals(item.kind())) {
                if (item.resourceId() == null || !resourceIds.add(item.resourceId()) || item.width() < 80 || item.height() < 70) throw invalid();
            } else if (item.resourceId() != null) throw invalid();
        }
        List<Item> placements = plan.items().stream().filter(item -> "RESOURCE".equals(item.kind())).toList();
        for (int i = 0; i < placements.size(); i++) for (int j = i + 1; j < placements.size(); j++) {
            Item a = placements.get(i), b = placements.get(j);
            if (a.x() < b.x() + b.width() && a.x() + a.width() > b.x() && a.y() < b.y() + b.height() && a.y() + a.height() > b.y()) throw invalid();
        }
        for (UUID id : resourceIds.stream().sorted().toList()) {
            var rows = db.query("SELECT id FROM operational_resources WHERE id=? AND tenant_id=? AND branch_id=? AND zone_id=? FOR UPDATE",
                    (rs, row) -> rs.getObject(1, UUID.class), id, context.tenantId(), branchId, zoneId);
            if (rows.isEmpty()) throw invalid();
        }
    }
    private void lockBranchAndZone(TenantContext context, UUID branchId, UUID zoneId) {
        var branches = db.query("SELECT id FROM branches WHERE id=? AND tenant_id=? FOR UPDATE", (rs, row) -> rs.getObject(1, UUID.class), branchId, context.tenantId());
        if (branches.isEmpty()) throw notFound();
        Integer count = db.queryForObject("SELECT count(*) FROM resource_zones WHERE id=? AND tenant_id=? AND branch_id=?", Integer.class, zoneId, context.tenantId(), branchId);
        if (count == null || count == 0) throw notFound();
    }
    private Plan find(TenantContext context, UUID branchId, UUID zoneId) {
        var rows = db.query("SELECT width,height,schema_version,version,items::text,updated_at FROM resource_floor_plans WHERE tenant_id=? AND branch_id=? AND zone_id=?",
                (rs, row) -> new Plan(zoneId, rs.getInt(1), rs.getInt(2), rs.getInt(3), rs.getLong(4), json.readTree(rs.getString(5)), rs.getObject(6, java.time.OffsetDateTime.class)), context.tenantId(), branchId, zoneId);
        if (!rows.isEmpty()) return rows.get(0);
        Integer zoneCount = db.queryForObject("SELECT count(*) FROM resource_zones WHERE id=? AND tenant_id=? AND branch_id=?", Integer.class, zoneId, context.tenantId(), branchId);
        if (zoneCount == null || zoneCount == 0) throw notFound();
        throw new FloorPlanMissing();
    }
    private static class FloorPlanMissing extends RuntimeException { }
    @ExceptionHandler(FloorPlanMissing.class)
    public ProblemDetail missingPlan() {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Khu vực chưa có sơ đồ");
        problem.setProperty("code", "FLOOR_PLAN_NOT_FOUND");
        return problem;
    }
    private static TenantContext context(UUID branchId) {
        TenantContext context = TenantContextHolder.getContext().filter(value -> value.tenantId() != null).orElseThrow(ResourceFloorPlanController::notFound);
        if (!context.isBranchAccessible(branchId)) throw notFound();
        return context;
    }
    private static BusinessRuleException invalid() { return new BusinessRuleException("Sơ đồ không hợp lệ hoặc bàn/phòng không thuộc khu vực"); }
    private static ResourceNotFoundException notFound() { return new ResourceNotFoundException("Không tìm thấy sơ đồ hoặc khu vực"); }
    private static IllegalStateTransitionException conflict() { return new IllegalStateTransitionException("Sơ đồ đã thay đổi; vui lòng tải lại"); }
}
