package com.multiindustry.platform.modules.identity.service;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StaffAccountService {
    private final UserRepository users;
    private final BranchRepository branches;
    private final PasswordEncoder passwords;

    public StaffAccountService(UserRepository users, BranchRepository branches, PasswordEncoder passwords) {
        this.users = users;
        this.branches = branches;
        this.passwords = passwords;
    }

    @Transactional(readOnly = true)
    public List<Account> list(TenantContext context) {
        return users.findAllByTenantId(context.tenantId()).stream()
                .filter(user -> owner(context) || manageable(context, user.getRoles(), user.getBranchIds()))
                .map(this::response).toList();
    }

    @Transactional
    public Account create(TenantContext context, String username, String fullName, String password, String role, Set<UUID> branchIds) {
        UUID tenantId = context.tenantId();
        requireManagedScope(context, role, branchIds);
        String login = username.trim();
        String name = fullName.trim();
        if (!login.matches("[A-Za-z0-9._-]{3,100}") || name.isEmpty() || name.length() > 255 ||
                !Set.of("ROLE_BRANCH_MANAGER", "ROLE_CASHIER").contains(role) || branchIds.isEmpty()) {
            throw new BusinessRuleException("Thông tin tài khoản không hợp lệ");
        }
        validatePassword(password);
        if (users.existsByUsername(login)) throw new DuplicateCodeException("Tên đăng nhập đã tồn tại");
        for (UUID id : branchIds) {
            var branch = branches.findByIdAndTenantId(id, tenantId)
                    .orElseThrow(() -> new BusinessRuleException("Chi nhánh không hợp lệ"));
            if (!Boolean.TRUE.equals(branch.getIsActive())) throw new BusinessRuleException("Chi nhánh không hoạt động");
        }
        User user = User.builder().tenantId(tenantId).username(login).fullName(name)
                .passwordHash(passwords.encode(password)).status("ACTIVE")
                .roles(Set.of(role)).branchIds(new HashSet<>(branchIds)).build();
        return response(users.saveAndFlush(user));
    }

    @Transactional
    public Account update(TenantContext context, UUID userId, String role, String status, Set<UUID> branchIds) {
        return update(context, userId, role, status, branchIds, false);
    }

    private Account update(TenantContext context, UUID userId, String role, String status, Set<UUID> branchIds, boolean fromProfile) {
        UUID tenantId = context.tenantId();
        User user = editable(context, userId);
        requireManagedScope(context, role, branchIds);
        if (users.hasEmployeeProfile(userId, tenantId) && (!user.getRoles().equals(Set.of(role)) || !fromProfile && !user.getBranchIds().equals(branchIds))) {
            throw new BusinessRuleException("Tài khoản đã liên kết hồ sơ: thay đổi chi nhánh trong hồ sơ; không thể đổi vai trò tại đây");
        }
        if (!Set.of("ROLE_BRANCH_MANAGER", "ROLE_CASHIER", "ROLE_STAFF").contains(role) || !Set.of("ACTIVE", "INACTIVE").contains(status)
                || ("ROLE_STAFF".equals(role) && !user.getRoles().contains("ROLE_STAFF"))) {
            throw new BusinessRuleException("Vai trò hoặc trạng thái không hợp lệ");
        }
        for (UUID id : branchIds) {
            var branch = branches.findByIdAndTenantId(id, tenantId).orElseThrow(() -> new BusinessRuleException("Chi nhánh không hợp lệ"));
            if (!Boolean.TRUE.equals(branch.getIsActive())) throw new BusinessRuleException("Chi nhánh không hoạt động");
        }
        if ("INACTIVE".equals(status) && !"INACTIVE".equals(user.getStatus())) user.setAuthVersion(user.getAuthVersion() + 1);
        user.setStatus(status);
        user.getRoles().clear(); user.getRoles().add(role);
        user.getBranchIds().clear(); user.getBranchIds().addAll(branchIds);
        return response(users.saveAndFlush(user));
    }

    @Transactional
    public void resetPassword(TenantContext context, UUID userId, String newPassword) {
        User user = editable(context, userId);
        setPassword(user, newPassword);
    }

    @Transactional
    public void updateBranches(TenantContext context, UUID userId, Set<UUID> branchIds) {
        User user = editable(context, userId);
        update(context, userId, user.getRoles().iterator().next(), user.getStatus(), branchIds, true);
    }

    @Transactional
    public void changePassword(UUID tenantId, UUID userId, String currentPassword, String newPassword) {
        User user = users.findLockedByIdAndTenantId(userId, tenantId).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản"));
        if (!passwords.matches(currentPassword, user.getPasswordHash())) throw new BusinessRuleException("Mật khẩu hiện tại không chính xác");
        if (user.isMustChangePassword() && passwords.matches(newPassword, user.getPasswordHash())) {
            throw new BusinessRuleException("Mật khẩu mới phải khác mật khẩu hiện tại");
        }
        setPassword(user, newPassword);
        user.setMustChangePassword(false);
    }

    private User editable(TenantContext context, UUID userId) {
        User user = users.findLockedByIdAndTenantId(userId, context.tenantId()).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản"));
        if (context.userId().equals(userId) || user.getRoles().size() != 1 || user.getRoles().stream().noneMatch(Set.of("ROLE_BRANCH_MANAGER", "ROLE_CASHIER", "ROLE_STAFF")::contains)
                || !owner(context) && !manageable(context, user.getRoles(), user.getBranchIds())) {
            throw new ResourceNotFoundException("Không tìm thấy tài khoản");
        }
        return user;
    }

    private static boolean owner(TenantContext context) { return context.hasRole("ROLE_BUSINESS_OWNER"); }
    private static boolean manageable(TenantContext context, Set<String> roles, Set<UUID> branchIds) {
        return context.hasRole("ROLE_BRANCH_MANAGER") && (roles.equals(Set.of("ROLE_STAFF")) || roles.equals(Set.of("ROLE_CASHIER"))) && !branchIds.isEmpty()
                && context.branchIds() != null && context.branchIds().containsAll(branchIds);
    }
    private static void requireManagedScope(TenantContext context, String role, Set<UUID> branchIds) {
        if (!owner(context) && !manageable(context, Set.of(role), branchIds)) throw new ResourceNotFoundException("Không tìm thấy tài khoản hoặc chi nhánh");
    }

    private void setPassword(User user, String password) {
        validatePassword(password);
        user.setPasswordHash(passwords.encode(password));
        user.setAuthVersion(user.getAuthVersion() + 1);
        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);
    }

    private static void validatePassword(String password) {
        if (password == null || password.isBlank() || password.length() < 8 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new BusinessRuleException("Mật khẩu cần ít nhất 8 ký tự và không được quá dài");
        }
    }

    private Account response(User user) {
        return new Account(user.getId(), user.getUsername(), user.getFullName(), user.getStatus(), Set.copyOf(user.getRoles()), Set.copyOf(users.findTenantBranchIds(user.getId(), user.getTenantId())), users.hasEmployeeProfile(user.getId(), user.getTenantId()));
    }

    public record Account(UUID id, String username, String fullName, String status, Set<String> roles, Set<UUID> branchIds, boolean linkedProfile) { }
}
