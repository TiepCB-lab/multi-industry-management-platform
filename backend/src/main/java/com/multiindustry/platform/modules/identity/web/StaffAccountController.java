package com.multiindustry.platform.modules.identity.web;

import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.identity.service.StaffAccountService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/staff-accounts")
@PreAuthorize("hasRole('BUSINESS_OWNER')")
public class StaffAccountController {
    private final StaffAccountService accounts;
    public StaffAccountController(StaffAccountService accounts) { this.accounts = accounts; }

    @GetMapping
    public List<StaffAccountService.Account> list() {
        return accounts.list(TenantContextHolder.getRequiredTenantId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public StaffAccountService.Account create(@Valid @RequestBody CreateAccount request) {
        return accounts.create(TenantContextHolder.getRequiredTenantId(), request.username(), request.fullName(),
                request.password(), request.role(), request.branchIds());
    }

    @PutMapping("/{id}")
    public StaffAccountService.Account update(@PathVariable UUID id, @Valid @RequestBody UpdateAccount request) {
        var context = TenantContextHolder.getContext().orElseThrow();
        return accounts.update(context.tenantId(), context.userId(), id, request.role(), request.status(), request.branchIds());
    }

    @PutMapping("/{id}/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@PathVariable UUID id, @Valid @RequestBody ResetPassword request) {
        var context = TenantContextHolder.getContext().orElseThrow();
        accounts.resetPassword(context.tenantId(), context.userId(), id, request.password());
    }

    public record CreateAccount(@NotBlank String username, @NotBlank String fullName, @NotBlank String password,
                                @NotBlank String role, @NotEmpty Set<@NotNull UUID> branchIds) { }
    public record UpdateAccount(@NotBlank String role, @NotBlank String status, @NotNull Set<@NotNull UUID> branchIds) { }
    public record ResetPassword(@NotBlank String password) { }
}
