package com.multiindustry.platform.modules.tenant.web;

import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.tenant.domain.Tenant;
import com.multiindustry.platform.modules.tenant.domain.TenantStatus;
import com.multiindustry.platform.modules.tenant.dto.TenantRequest;
import com.multiindustry.platform.modules.tenant.service.TenantService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/v1/tenants")
public class TenantController {
    private final TenantService tenants;

    public TenantController(TenantService tenants) {
        this.tenants = tenants;
    }

    @PostMapping
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public ResponseEntity<Tenant> create(@Valid @RequestBody TenantRequest request) {
        Tenant tenant = tenants.create(request);
        return ResponseEntity.created(ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}")
                .buildAndExpand(tenant.getId()).toUri()).body(tenant);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('SYSTEM_ADMIN','BUSINESS_OWNER')")
    public Tenant get(@PathVariable UUID id) {
        TenantContext context = TenantContextHolder.getContext()
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy doanh nghiệp"));
        boolean admin = context.roles().stream()
                .anyMatch(role -> role.equals("SYSTEM_ADMIN") || role.equals("ROLE_SYSTEM_ADMIN"));
        if (!admin && !id.equals(context.tenantId())) {
            throw new ResourceNotFoundException("Không tìm thấy doanh nghiệp");
        }
        return tenants.get(id);
    }

    public record StatusRequest(@NotNull TenantStatus status) {}

    @PutMapping("/{id}/status")
    @PreAuthorize("hasRole('SYSTEM_ADMIN')")
    public Tenant status(@PathVariable UUID id, @Valid @RequestBody StatusRequest request) {
        return tenants.updateStatus(id, request.status());
    }
}
