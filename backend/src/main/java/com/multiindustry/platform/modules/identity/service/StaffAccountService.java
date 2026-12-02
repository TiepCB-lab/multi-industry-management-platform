package com.multiindustry.platform.modules.identity.service;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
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
    public List<Account> list(UUID tenantId) {
        return users.findAllByTenantId(tenantId).stream().map(this::response).toList();
    }

    @Transactional
    public Account create(UUID tenantId, String username, String fullName, String password, String role, Set<UUID> branchIds) {
        String login = username.trim();
        String name = fullName.trim();
        if (!login.matches("[A-Za-z0-9._-]{3,100}") || name.isEmpty() || name.length() > 255 ||
                !Set.of("ROLE_BRANCH_MANAGER", "ROLE_STAFF").contains(role) || branchIds.isEmpty()) {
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
    public Account update(UUID tenantId, UUID actorId, UUID userId, String role, String status, Set<UUID> branchIds) {
        User user = editable(tenantId, actorId, userId);
        if (!Set.of("ROLE_BRANCH_MANAGER", "ROLE_STAFF").contains(role) || !Set.of("ACTIVE", "INACTIVE").contains(status)) {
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
    public void resetPassword(UUID tenantId, UUID actorId, UUID userId, String newPassword) {
        User user = editable(tenantId, actorId, userId);
        setPassword(user, newPassword);
    }

    @Transactional
    public void changePassword(UUID tenantId, UUID userId, String currentPassword, String newPassword) {
        User user = users.findLockedByIdAndTenantId(userId, tenantId).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản"));
        if (!passwords.matches(currentPassword, user.getPasswordHash())) throw new BusinessRuleException("Mật khẩu hiện tại không chính xác");
        setPassword(user, newPassword);
    }

    private User editable(UUID tenantId, UUID actorId, UUID userId) {
        User user = users.findLockedByIdAndTenantId(userId, tenantId).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản"));
        if (actorId.equals(userId) || user.getRoles().size() != 1 || user.getRoles().stream().noneMatch(Set.of("ROLE_BRANCH_MANAGER", "ROLE_STAFF")::contains)) {
            throw new ResourceNotFoundException("Không tìm thấy tài khoản");
        }
        return user;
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
        return new Account(user.getId(), user.getUsername(), user.getFullName(), user.getStatus(), Set.copyOf(user.getRoles()), Set.copyOf(users.findTenantBranchIds(user.getId(), user.getTenantId())));
    }

    public record Account(UUID id, String username, String fullName, String status, Set<String> roles, Set<UUID> branchIds) { }
}
