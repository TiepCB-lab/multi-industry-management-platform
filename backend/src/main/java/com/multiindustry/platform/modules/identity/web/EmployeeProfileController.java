package com.multiindustry.platform.modules.identity.web;

import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.modules.identity.service.StaffAccountService;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/employee-profiles")
@PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
public class EmployeeProfileController {
    private final JdbcTemplate db;
    private final StaffAccountService accounts;
    public EmployeeProfileController(JdbcTemplate db, StaffAccountService accounts) { this.db = db; this.accounts = accounts; }
    public record Input(UUID branchId, Set<@NotNull UUID> branchIds, @NotBlank @Size(max=255) String fullName,
                        @Size(max=30) String phone, @NotBlank @Size(max=100) String jobTitle, boolean active) { }
    public record Profile(UUID id, UUID branchId, String fullName, String phone, String jobTitle, boolean active, UUID userId, Set<UUID> branchIds) { }
    public record AccountInput(@NotBlank String username, @NotBlank String password) { }

    @GetMapping
    public List<Profile> list(@RequestParam UUID branchId) {
        TenantContext context = context(); requireBranch(context, branchId);
        return db.query("select p.id,p.branch_id,p.full_name,p.phone,p.job_title,p.active,p.user_id from employee_profiles p join employee_profile_branches pb on pb.profile_id=p.id where p.tenant_id=? and pb.branch_id=? order by p.full_name,p.id",
                (rs, n) -> profile(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4), rs.getString(5), rs.getBoolean(6), rs.getObject(7, UUID.class)), context.tenantId(), branchId).stream()
                .filter(p -> context.hasRole("ROLE_BUSINESS_OWNER") || context.branchIds() != null && context.branchIds().containsAll(p.branchIds())).toList();
    }

    @PostMapping
    @Transactional
    public Profile create(@Valid @RequestBody Input input) {
        TenantContext context = context(); Set<UUID> selected = selectedBranches(input); selected.forEach(id -> requireBranch(context, id));
        if (!context.hasRole("ROLE_BUSINESS_OWNER") && "Quản lý chi nhánh".equals(input.jobTitle().trim())) throw new ResourceNotFoundException("Không tìm thấy hồ sơ nhân viên");
        UUID id = UUID.randomUUID();
        UUID first = selected.iterator().next();
        db.update("insert into employee_profiles(id,tenant_id,branch_id,full_name,phone,job_title,active) values (?,?,?,?,?,?,?)",
                id, context.tenantId(), first, input.fullName().trim(), input.phone(), input.jobTitle().trim(), input.active());
        selected.forEach(branch -> db.update("insert into employee_profile_branches(profile_id,branch_id) values (?,?)", id, branch));
        return new Profile(id, first, input.fullName().trim(), input.phone(), input.jobTitle().trim(), input.active(), null, selected);
    }

    @PutMapping("/{id}")
    @Transactional
    public Profile update(@PathVariable UUID id, @Valid @RequestBody Input input) {
        TenantContext context = context(); Set<UUID> selected = selectedBranches(input); selected.forEach(branch -> requireBranch(context, branch));
        Profile existing = locked(context, id); existing.branchIds().forEach(branch -> requireExistingBranch(context, branch));
        if (!context.hasRole("ROLE_BUSINESS_OWNER") && "Quản lý chi nhánh".equals(input.jobTitle().trim())) throw new ResourceNotFoundException("Không tìm thấy hồ sơ nhân viên");
        UUID first = selected.iterator().next();
        int changed = db.update("update employee_profiles set full_name=?,phone=?,job_title=?,active=?,branch_id=? where id=? and tenant_id=? and (user_id is null or job_title=?) and (? or job_title<>'Quản lý chi nhánh')",
                input.fullName().trim(), input.phone(), input.jobTitle().trim(), input.active(), first, id, context.tenantId(), input.jobTitle().trim(), context.hasRole("ROLE_BUSINESS_OWNER"));
        if (changed == 0) throw new ResourceNotFoundException("Không tìm thấy hồ sơ nhân viên");
        if (existing.userId() != null && !existing.branchIds().equals(selected)) accounts.updateBranches(context, existing.userId(), selected);
        db.update("delete from employee_profile_branches where profile_id=?", id);
        selected.forEach(branch -> db.update("insert into employee_profile_branches(profile_id,branch_id) values (?,?)", id, branch));
        return new Profile(id, first, input.fullName().trim(), input.phone(), input.jobTitle().trim(), input.active(), existing.userId(), selected);
    }

    @PostMapping("/{id}/account")
    @Transactional
    public StaffAccountService.Account createAccount(@PathVariable UUID id, @Valid @RequestBody AccountInput input) {
        TenantContext context = context();
        Profile profile = locked(context, id); profile.branchIds().forEach(branch -> requireBranch(context, branch));
        if (!profile.active() || profile.userId() != null) throw new BusinessRuleException("Hồ sơ không hoạt động hoặc đã có tài khoản");
        String role = switch (profile.jobTitle()) {
            case "Thu ngân" -> "ROLE_CASHIER";
            case "Quản lý chi nhánh" -> "ROLE_BRANCH_MANAGER";
            default -> throw new BusinessRuleException("Vị trí này chưa hỗ trợ tài khoản đăng nhập");
        };
        var account = accounts.create(context, input.username(), profile.fullName(), input.password(), role, profile.branchIds());
        db.update("update employee_profiles set user_id=? where id=? and tenant_id=?", account.id(), id, context.tenantId());
        return account;
    }

    private Profile locked(TenantContext context, UUID id) {
        List<Profile> matches = db.query("select id,branch_id,full_name,phone,job_title,active,user_id from employee_profiles where id=? and tenant_id=? for update",
                (rs, n) -> profile(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4), rs.getString(5), rs.getBoolean(6), rs.getObject(7, UUID.class)), id, context.tenantId());
        if (matches.isEmpty()) throw new ResourceNotFoundException("Không tìm thấy hồ sơ nhân viên");
        return matches.getFirst();
    }
    private Profile profile(UUID id, UUID branch, String name, String phone, String title, boolean active, UUID userId) {
        return new Profile(id, branch, name, phone, title, active, userId,
                Set.copyOf(db.queryForList("select branch_id from employee_profile_branches where profile_id=?", UUID.class, id)));
    }
    private static Set<UUID> selectedBranches(Input input) {
        Set<UUID> selected = input.branchIds() != null ? input.branchIds() : input.branchId() != null ? Set.of(input.branchId()) : Set.of();
        if (selected.isEmpty()) throw new BusinessRuleException("Chọn ít nhất một chi nhánh");
        return selected;
    }

    private void requireBranch(TenantContext context, UUID id) {
        if (!context.hasRole("ROLE_BUSINESS_OWNER") && !context.isBranchAccessible(id)) throw new ResourceNotFoundException("Không tìm thấy chi nhánh");
        Integer count = db.queryForObject("select count(*) from branches where id=? and tenant_id=? and is_active=true", Integer.class, id, context.tenantId());
        if (count == null || count == 0) throw new ResourceNotFoundException("Không tìm thấy chi nhánh");
    }
    private void requireExistingBranch(TenantContext context, UUID id) {
        if (!context.hasRole("ROLE_BUSINESS_OWNER") && !context.isBranchAccessible(id)) throw new ResourceNotFoundException("Không tìm thấy chi nhánh");
        Integer count = db.queryForObject("select count(*) from branches where id=? and tenant_id=?", Integer.class, id, context.tenantId());
        if (count == null || count == 0) throw new ResourceNotFoundException("Không tìm thấy chi nhánh");
    }
    private static TenantContext context() { return TenantContextHolder.getContext().orElseThrow(); }
}
