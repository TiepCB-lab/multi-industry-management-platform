package com.multiindustry.platform.modules.configuration.web;

import com.multiindustry.platform.modules.configuration.service.ConfigurationService;
import com.multiindustry.platform.modules.configuration.domain.TenantConfiguration;
import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

/**
 * Controller cung cấp REST API cấu hình mẫu ngành và kích hoạt cấu hình runtime.
 */
@RestController
@RequestMapping("/api/v1/configurations")
public class ConfigurationController {

    private final ConfigurationService configurationService;

    public ConfigurationController(ConfigurationService configurationService) {
        this.configurationService = configurationService;
    }

    @GetMapping("/active")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public TenantConfiguration active() {
        return configurationService.getActiveConfiguration(context().tenantId());
    }

    @PostMapping("/drafts")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public TenantConfiguration draft(@RequestBody DraftRequest request) {
        if (request.schemaData() == null) throw new com.multiindustry.platform.common.exception.BusinessRuleException("Thiếu cấu hình");
        return configurationService.createDraft(context().tenantId(), request.version(), request.schemaData().toString());
    }

    @PostMapping("/{id}/activate")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public TenantConfiguration activate(@PathVariable UUID id, @RequestHeader(value = "X-Expected-Configuration", required = false) String expectedActiveId) {
        TenantContext context = context();
        return configurationService.activateConfiguration(context.tenantId(), id, context.username(), expectedActiveId);
    }

    @PostMapping("/rollback/{version}")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public TenantConfiguration rollback(@PathVariable String version) {
        TenantContext context = context();
        return configurationService.rollbackConfiguration(context.tenantId(), version, context.username());
    }

    private static TenantContext context() {
        return TenantContextHolder.getContext().filter(c -> c.tenantId() != null)
                .orElseThrow(() -> new TenantAccessDeniedException("Không xác định tenant"));
    }

    public record DraftRequest(String version, JsonNode schemaData) { }
}
