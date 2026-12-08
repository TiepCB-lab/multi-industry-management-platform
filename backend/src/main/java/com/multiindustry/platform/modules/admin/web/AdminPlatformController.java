package com.multiindustry.platform.modules.admin.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.AuditLogEntry;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.CreateOwnerRequest;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.DashboardResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.HealthResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.OwnerSummary;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.PageResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.ProvisionTenantRequest;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.ProvisionTenantResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.ResetOwnerPasswordRequest;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.TenantDetail;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.TenantSummary;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.UpdateOwnerRequest;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.UpdateTenantRequest;
import com.multiindustry.platform.modules.admin.service.AdminAuditService;
import com.multiindustry.platform.modules.admin.service.AdminAuditService.ActorRef;
import com.multiindustry.platform.modules.admin.service.AdminAuditService.TargetRef;
import com.multiindustry.platform.modules.admin.service.AdminPlatformService;
import com.multiindustry.platform.modules.tenant.domain.IndustryType;
import com.multiindustry.platform.modules.tenant.domain.TenantStatus;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('SYSTEM_ADMIN')")
public class AdminPlatformController {
    private static final String TARGET_TENANT = "TENANT";
    private static final String TARGET_OWNER = "OWNER";
    private static final String OUTCOME_FAILURE = "FAILURE";

    private final AdminPlatformService platform;
    private final AdminAuditService audit;

    public AdminPlatformController(AdminPlatformService platform, AdminAuditService audit) {
        this.platform = platform;
        this.audit = audit;
    }

    @GetMapping("/dashboard")
    public DashboardResponse dashboard() {
        return platform.getDashboard();
    }

    @GetMapping("/tenants")
    public PageResponse<TenantSummary> listTenants(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) IndustryType industry,
            @RequestParam(required = false) TenantStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return platform.listTenants(search, industry, status, page, size);
    }

    @GetMapping("/tenants/{id}")
    public TenantDetail getTenant(@PathVariable UUID id) {
        return platform.getTenantDetail(id);
    }

    @PostMapping("/tenants")
    public ResponseEntity<ProvisionTenantResponse> provisionTenant(@Valid @RequestBody ProvisionTenantRequest request) {
        TenantContext actor = actor();
        ProvisionTenantResponse created = recordFailureOnError(actor, new TargetRef(null, TARGET_TENANT, null),
                "TENANT_PROVISION", () -> platform.provisionTenant(actor, request));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/tenants/{id}")
    public TenantDetail updateTenant(@PathVariable UUID id, @Valid @RequestBody UpdateTenantRequest request) {
        TenantContext actor = actor();
        return recordFailureOnError(actor, new TargetRef(id, TARGET_TENANT, id), "TENANT_UPDATE",
                () -> platform.updateTenant(actor, id, request));
    }

    @PostMapping("/tenants/{id}/suspend")
    public TenantDetail suspendTenant(@PathVariable UUID id) {
        TenantContext actor = actor();
        return recordFailureOnError(actor, new TargetRef(id, TARGET_TENANT, id), "TENANT_SUSPEND",
                () -> platform.suspendTenant(actor, id));
    }

    @PostMapping("/tenants/{id}/activate")
    public TenantDetail activateTenant(@PathVariable UUID id) {
        TenantContext actor = actor();
        return recordFailureOnError(actor, new TargetRef(id, TARGET_TENANT, id), "TENANT_ACTIVATE",
                () -> platform.activateTenant(actor, id));
    }

    @PostMapping("/tenants/{id}/owners")
    public ResponseEntity<OwnerSummary> provisionOwner(@PathVariable UUID id,
            @Valid @RequestBody CreateOwnerRequest request) {
        TenantContext actor = actor();
        OwnerSummary created = recordFailureOnError(actor, new TargetRef(id, TARGET_OWNER, null), "OWNER_PROVISION",
                () -> platform.provisionOwner(actor, id, request));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/owners")
    public PageResponse<OwnerSummary> listOwners(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID tenantId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return platform.listOwners(search, status, tenantId, page, size);
    }

    @PatchMapping("/owners/{id}")
    public OwnerSummary updateOwner(@PathVariable UUID id, @Valid @RequestBody UpdateOwnerRequest request) {
        TenantContext actor = actor();
        return recordFailureOnError(actor, new TargetRef(null, TARGET_OWNER, id), "OWNER_UPDATE",
                () -> platform.updateOwner(actor, id, request));
    }

    @PostMapping("/owners/{id}/deactivate")
    public OwnerSummary deactivateOwner(@PathVariable UUID id) {
        TenantContext actor = actor();
        return recordFailureOnError(actor, new TargetRef(null, TARGET_OWNER, id), "OWNER_DEACTIVATE",
                () -> platform.deactivateOwner(actor, id));
    }

    @PostMapping("/owners/{id}/activate")
    public OwnerSummary activateOwner(@PathVariable UUID id) {
        TenantContext actor = actor();
        return recordFailureOnError(actor, new TargetRef(null, TARGET_OWNER, id), "OWNER_ACTIVATE",
                () -> platform.activateOwner(actor, id));
    }

    @PostMapping("/owners/{id}/reset-password")
    public ResponseEntity<Void> resetOwnerPassword(@PathVariable UUID id,
            @Valid @RequestBody ResetOwnerPasswordRequest request) {
        TenantContext actor = actor();
        recordFailureOnError(actor, new TargetRef(null, TARGET_OWNER, id), "OWNER_RESET_PASSWORD", () -> {
            platform.resetOwnerPassword(actor, id, request);
            return null;
        });
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/owners/{id}/unlock")
    public OwnerSummary unlockOwner(@PathVariable UUID id) {
        TenantContext actor = actor();
        return recordFailureOnError(actor, new TargetRef(null, TARGET_OWNER, id), "OWNER_UNLOCK",
                () -> platform.unlockOwner(actor, id));
    }

    @GetMapping("/audit")
    public PageResponse<AuditLogEntry> listAudit(
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String outcome,
            @RequestParam(required = false) UUID tenantId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return audit.list(action, outcome, tenantId, page, size);
    }

    @GetMapping("/health")
    public HealthResponse health() {
        return platform.getHealth();
    }

    private TenantContext actor() {
        return TenantContextHolder.getContext()
                .orElseThrow(() -> new TenantAccessDeniedException("Yêu cầu chưa được xác thực"));
    }

    private <T> T recordFailureOnError(TenantContext actor, TargetRef target, String action, Supplier<T> operation) {
        try {
            return operation.get();
        } catch (RuntimeException ex) {
            audit.recordOutcomeIndependent(new ActorRef(actor.userId(), actor.username()), target,
                    action, OUTCOME_FAILURE, Map.of("errorType", ex.getClass().getSimpleName()));
            throw ex;
        }
    }
}
