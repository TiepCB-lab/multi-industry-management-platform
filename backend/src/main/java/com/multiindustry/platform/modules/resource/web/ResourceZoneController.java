package com.multiindustry.platform.modules.resource.web;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/branches/{branchId}/zones")
public class ResourceZoneController {
    private final JdbcTemplate db;
    public ResourceZoneController(JdbcTemplate db) { this.db = db; }

    public record Zone(UUID id, String name, int sortOrder, long version) { }
    public record ZoneList(long revision, List<Zone> zones) { }
    public record CreateZone(@NotBlank @Size(max = 100) String name, @NotNull Long revision) { }
    public record RenameZone(@NotBlank @Size(max = 100) String name, @NotNull Long version) { }
    public record ReorderZones(@NotNull Long revision, @NotNull List<@NotNull UUID> zoneIds) { }

    @GetMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    @Transactional(readOnly = true)
    public ZoneList list(@PathVariable UUID branchId) {
        TenantContext context = context(branchId);
        long revision = revision(context, branchId, false);
        return new ZoneList(revision, zones(context, branchId));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    @Transactional
    public ZoneList create(@PathVariable UUID branchId, @Valid @RequestBody CreateZone request) {
        TenantContext context = context(branchId);
        checkRevision(context, branchId, request.revision());
        db.update("INSERT INTO resource_zones(id,tenant_id,branch_id,name,sort_order) VALUES (?,?,?,?,(SELECT COALESCE(MAX(sort_order),-1)+1 FROM resource_zones WHERE tenant_id=? AND branch_id=?))",
                UUID.randomUUID(), context.tenantId(), branchId, request.name().trim(), context.tenantId(), branchId);
        bump(context, branchId);
        return new ZoneList(request.revision() + 1, zones(context, branchId));
    }

    @PatchMapping("/{zoneId}")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    @Transactional
    public Zone rename(@PathVariable UUID branchId, @PathVariable UUID zoneId, @Valid @RequestBody RenameZone request) {
        TenantContext context = context(branchId);
        revision(context, branchId, true);
        requireZone(context, branchId, zoneId);
        int changed = db.update("UPDATE resource_zones SET name=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_id=? AND branch_id=? AND version=?",
                request.name().trim(), zoneId, context.tenantId(), branchId, request.version());
        if (changed != 1) throw conflict();
        return zones(context, branchId).stream().filter(zone -> zone.id().equals(zoneId)).findFirst().orElseThrow(ResourceZoneController::notFound);
    }

    @PutMapping("/order")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    @Transactional
    public ZoneList reorder(@PathVariable UUID branchId, @Valid @RequestBody ReorderZones request) {
        TenantContext context = context(branchId);
        checkRevision(context, branchId, request.revision());
        List<UUID> existing = zones(context, branchId).stream().map(Zone::id).toList();
        if (request.zoneIds().size() != existing.size() || !new java.util.HashSet<>(request.zoneIds()).equals(new java.util.HashSet<>(existing)))
            throw new BusinessRuleException("Danh sách khu vực không hợp lệ");
        for (int i = 0; i < request.zoneIds().size(); i++)
            db.update("UPDATE resource_zones SET sort_order=? WHERE id=? AND tenant_id=? AND branch_id=?", i, request.zoneIds().get(i), context.tenantId(), branchId);
        bump(context, branchId);
        return new ZoneList(request.revision() + 1, zones(context, branchId));
    }

    @DeleteMapping("/{zoneId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    @Transactional
    public void delete(@PathVariable UUID branchId, @PathVariable UUID zoneId, @RequestParam long version, @RequestParam long revision) {
        TenantContext context = context(branchId);
        checkRevision(context, branchId, revision);
        requireZone(context, branchId, zoneId);
        Integer count = db.queryForObject("SELECT count(*) FROM operational_resources WHERE tenant_id=? AND branch_id=? AND zone_id=?", Integer.class, context.tenantId(), branchId, zoneId);
        if (count == null || count > 0) throw new IllegalStateTransitionException("Khu vực còn bàn/phòng");
        if (db.update("DELETE FROM resource_zones WHERE tenant_id=? AND branch_id=? AND id=? AND version=?", context.tenantId(), branchId, zoneId, version) != 1) throw conflict();
        bump(context, branchId);
    }

    private static TenantContext context(UUID branchId) {
        TenantContext context = TenantContextHolder.getContext().filter(value -> value.tenantId() != null).orElseThrow(ResourceZoneController::notFound);
        if (!context.isBranchAccessible(branchId)) throw notFound();
        return context;
    }
    private long revision(TenantContext context, UUID branchId, boolean lock) {
        var values = db.query("SELECT zone_revision FROM branches WHERE id=? AND tenant_id=?" + (lock ? " FOR UPDATE" : ""),
                (rs, row) -> rs.getLong(1), branchId, context.tenantId());
        return values.stream().findFirst().orElseThrow(ResourceZoneController::notFound);
    }
    private void checkRevision(TenantContext context, UUID branchId, long expected) {
        if (revision(context, branchId, true) != expected) throw conflict();
    }
    private void bump(TenantContext context, UUID branchId) {
        db.update("UPDATE branches SET zone_revision=zone_revision+1 WHERE id=? AND tenant_id=?", branchId, context.tenantId());
    }
    private void requireZone(TenantContext context, UUID branchId, UUID zoneId) {
        Integer count = db.queryForObject("SELECT count(*) FROM resource_zones WHERE id=? AND tenant_id=? AND branch_id=?", Integer.class, zoneId, context.tenantId(), branchId);
        if (count == null || count == 0) throw notFound();
    }
    private List<Zone> zones(TenantContext context, UUID branchId) {
        return db.query("SELECT id,name,sort_order,version FROM resource_zones WHERE tenant_id=? AND branch_id=? ORDER BY sort_order,id",
                (rs, row) -> new Zone(rs.getObject("id", UUID.class), rs.getString("name"), rs.getInt("sort_order"), rs.getLong("version")), context.tenantId(), branchId);
    }
    private static ResourceNotFoundException notFound() { return new ResourceNotFoundException("Không tìm thấy chi nhánh hoặc khu vực"); }
    private static IllegalStateTransitionException conflict() { return new IllegalStateTransitionException("Dữ liệu đã thay đổi; vui lòng tải lại"); }
}
