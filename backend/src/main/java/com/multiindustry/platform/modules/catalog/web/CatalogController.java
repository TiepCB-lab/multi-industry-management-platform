package com.multiindustry.platform.modules.catalog.web;

import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.catalog.domain.CatalogItem;
import com.multiindustry.platform.modules.catalog.dto.CatalogItemRequest;
import com.multiindustry.platform.modules.catalog.service.CatalogService;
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
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/v1/catalog/items")
public class CatalogController {
    private final CatalogService items;

    public CatalogController(CatalogService items) {
        this.items = items;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    public List<CatalogItem> list() {
        return items.list(TenantContextHolder.getRequiredTenantId());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    public CatalogItem get(@PathVariable UUID id) {
        return items.get(TenantContextHolder.getRequiredTenantId(), id);
    }

    @PostMapping
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public ResponseEntity<CatalogItem> create(@Valid @RequestBody CatalogItemRequest request) {
        CatalogItem item = items.create(TenantContextHolder.getRequiredTenantId(), request);
        return ResponseEntity.created(ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}")
                .buildAndExpand(item.getId()).toUri()).body(item);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public CatalogItem update(@PathVariable UUID id, @Valid @RequestBody CatalogItemRequest request) {
        return items.update(TenantContextHolder.getRequiredTenantId(), id, request);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public ResponseEntity<Void> deactivate(@PathVariable UUID id) {
        items.deactivate(TenantContextHolder.getRequiredTenantId(), id);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/permanent")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public ResponseEntity<Void> deletePermanently(@PathVariable UUID id) {
        items.deletePermanently(TenantContextHolder.getRequiredTenantId(), id);
        return ResponseEntity.noContent().build();
    }
}
