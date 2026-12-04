package com.multiindustry.platform.modules.identity;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import com.multiindustry.platform.modules.identity.service.StaffAccountService;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

class StaffManagerScopeTest {
    @Test void managerCannotManageOtherManagersOrStaffOutsideAssignedBranches() {
        var users = mock(UserRepository.class);
        var service = new StaffAccountService(users, mock(BranchRepository.class), mock(PasswordEncoder.class));
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), other = UUID.randomUUID(), actor = UUID.randomUUID(), target = UUID.randomUUID();
        var context = new TenantContext(tenant, List.of(branch), branch, actor, "manager", List.of("ROLE_BRANCH_MANAGER"));
        User employee = User.builder().tenantId(tenant).roles(Set.of("ROLE_STAFF")).branchIds(Set.of(branch, other)).build();
        when(users.findLockedByIdAndTenantId(target, tenant)).thenReturn(Optional.of(employee));
        assertThrows(ResourceNotFoundException.class, () -> service.resetPassword(context, target, "password123"));
        assertThrows(ResourceNotFoundException.class, () -> service.create(context, "user", "User", "password123", "ROLE_BRANCH_MANAGER", Set.of(branch)));
        assertThrows(ResourceNotFoundException.class, () -> service.create(context, "user", "User", "password123", "ROLE_STAFF", Set.of(other)));
        employee.setBranchIds(Set.of(branch)); employee.setRoles(Set.of("ROLE_BRANCH_MANAGER"));
        assertThrows(ResourceNotFoundException.class, () -> service.resetPassword(context, target, "password123"));
        verify(users, never()).saveAndFlush(any());
    }

    @Test void existingStaffRoleCannotBeCreatedAndCashiersCannotBeAssignedOutsideScope() {
        var users = mock(UserRepository.class);
        var service = new StaffAccountService(users, mock(BranchRepository.class), mock(PasswordEncoder.class));
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), other = UUID.randomUUID();
        var owner = new TenantContext(tenant, List.of(branch), branch, UUID.randomUUID(), "owner", List.of("ROLE_BUSINESS_OWNER"));
        var manager = new TenantContext(tenant, List.of(branch), branch, UUID.randomUUID(), "manager", List.of("ROLE_BRANCH_MANAGER"));
        assertThrows(BusinessRuleException.class, () -> service.create(owner, "user", "User", "password123", "ROLE_STAFF", Set.of(branch)));
        assertThrows(ResourceNotFoundException.class, () -> service.create(manager, "user", "User", "password123", "ROLE_CASHIER", Set.of(other)));
        verify(users, never()).saveAndFlush(any());
    }
}
