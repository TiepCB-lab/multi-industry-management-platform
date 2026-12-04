package com.multiindustry.platform.modules.tenant.web;

import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.tenant.domain.Branch;
import com.multiindustry.platform.modules.tenant.dto.BranchRequest;
import com.multiindustry.platform.modules.tenant.service.BranchService;
import jakarta.validation.Valid;
import java.util.List;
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
@RequestMapping("/api/v1/branches")
public class BranchController {
    private final BranchService branches;

    public BranchController(BranchService branches) {
        this.branches = branches;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public List<Branch> list() {
        TenantContext context = context();
        List<Branch> result = branches.list(TenantContextHolder.getRequiredTenantId());
        return isOwner(context) ? result : result.stream().filter(branch -> context.isBranchAccessible(branch.getId())).toList();
    }

    @GetMapping("/mine")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    public List<BranchName> mine() {
        TenantContext current = context();
        return branches.list(current.tenantId()).stream().filter(branch -> current.isBranchAccessible(branch.getId()))
                .map(branch -> new BranchName(branch.getId(), branch.getName())).toList();
    }
    public record BranchName(UUID id, String name) { }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public Branch get(@PathVariable UUID id) {
        TenantContext context = context();
        if (!isOwner(context) && !context.isBranchAccessible(id)) {
            throw new ResourceNotFoundException("Không tìm thấy chi nhánh");
        }
        return branches.get(TenantContextHolder.getRequiredTenantId(), id);
    }

    @PostMapping
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public ResponseEntity<Branch> create(@Valid @RequestBody BranchRequest request) {
        TenantContext context = context();
        Branch branch = branches.create(TenantContextHolder.getRequiredTenantId(), context.userId(), request);
        return ResponseEntity.created(ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}")
                .buildAndExpand(branch.getId()).toUri()).body(branch);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    public Branch update(@PathVariable UUID id, @Valid @RequestBody BranchRequest request) {
        return branches.update(TenantContextHolder.getRequiredTenantId(), id, request);
    }

    private static TenantContext context() {
        return TenantContextHolder.getContext()
                .orElseThrow(() -> new TenantAccessDeniedException("Không xác định tenant"));
    }

    private static boolean isOwner(TenantContext context) {
        return context.roles().stream()
                .anyMatch(role -> role.equals("BUSINESS_OWNER") || role.equals("ROLE_BUSINESS_OWNER"));
    }
}
