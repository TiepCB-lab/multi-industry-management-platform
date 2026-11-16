package com.multiindustry.platform.modules.resource.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import com.multiindustry.platform.modules.resource.dto.ResourceRequest;
import com.multiindustry.platform.modules.resource.service.ResourceService;
import com.multiindustry.platform.modules.resource.service.IndustryResourcePolicy;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/v1/resources")
public class ResourceController {
    private final ResourceService resources;
    private final IndustryResourcePolicy industryPolicy;
    public ResourceController(ResourceService resources, IndustryResourcePolicy industryPolicy) {
        this.resources = resources;
        this.industryPolicy = industryPolicy;
    }

    @GetMapping("/allowed-type")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    public java.util.Map<String, ResourceType> allowedType() {
        return java.util.Map.of("resourceType", industryPolicy.allowedType(context().tenantId()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    public List<OperationalResource> list(@RequestParam UUID branchId,
            @RequestParam(required = false) ResourceStatus status,
            @RequestParam(required = false) ResourceType resourceType) {
        return resources.list(context(), branchId).stream()
                .filter(resource -> status == null || resource.getStatus() == status)
                .filter(resource -> resourceType == null || resource.getResourceType() == resourceType)
                .toList();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    public OperationalResource get(@PathVariable UUID id) { return resources.get(context(), id); }

    @PostMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public ResponseEntity<OperationalResource> create(@Valid @RequestBody ResourceRequest request) {
        OperationalResource resource = resources.create(context(), request);
        return ResponseEntity.created(ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}")
                .buildAndExpand(resource.getId()).toUri()).body(resource);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public OperationalResource update(@PathVariable UUID id, @Valid @RequestBody ResourceRequest request) {
        return resources.update(context(), id, request);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        resources.delete(context(), id);
        return ResponseEntity.noContent().build();
    }

    private TenantContext context() {
        return TenantContextHolder.getContext()
                .filter(value -> value.tenantId() != null)
                .orElseThrow(() -> new TenantAccessDeniedException("Không xác định tenant"));
    }
}
