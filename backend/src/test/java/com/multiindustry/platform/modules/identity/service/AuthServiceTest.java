package com.multiindustry.platform.modules.identity.service;

import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AuthServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final AuthService service = new AuthService(users, mock(PasswordEncoder.class), mock(JwtTokenProvider.class),
            mock(com.multiindustry.platform.modules.tenant.repository.TenantRepository.class));

    @Test
    void profileContainsIndependentCopiesOfRolesAndBranches() {
        UUID userId = UUID.randomUUID();
        UUID tenantId = UUID.randomUUID();
        UUID branchId = UUID.randomUUID();
        Set<UUID> branches = new HashSet<>(Set.of(branchId));
        Set<String> roles = new HashSet<>(Set.of("ROLE_STAFF"));
        User user = User.builder().tenantId(tenantId).username("staff").fullName("Staff")
                .roles(roles).branchIds(branches).build();
        user.setId(userId);
        when(users.findByIdAndTenantId(userId, tenantId)).thenReturn(Optional.of(user));
        when(users.findTenantBranchIds(userId, tenantId)).thenReturn(java.util.List.of(branchId));

        var profile = service.getCurrentUserProfile(userId, tenantId);
        branches.clear();
        roles.clear();

        assertEquals(Set.of(branchId), profile.getBranchIds());
        assertEquals(Set.of("ROLE_STAFF"), profile.getRoles());
        assertEquals(tenantId, profile.getTenantId());
    }

    @Test
    void profileDoesNotReturnUserOutsideTenant() {
        UUID userId = UUID.randomUUID();
        UUID tenantId = UUID.randomUUID();
        when(users.findByIdAndTenantId(userId, tenantId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> service.getCurrentUserProfile(userId, tenantId));
        verify(users).findByIdAndTenantId(userId, tenantId);
    }
}
