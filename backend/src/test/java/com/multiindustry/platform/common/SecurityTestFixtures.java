package com.multiindustry.platform.common;

import com.multiindustry.platform.common.security.AuthenticatedSessionService;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.identity.domain.User;
import io.jsonwebtoken.Claims;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

public final class SecurityTestFixtures {
    private SecurityTestFixtures() { }

    public static void persistedUser(JdbcTemplate db, User user) {
        UUID tenant = user.getTenantId();
        db.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE') ON CONFLICT (id) DO NOTHING", tenant, "test-" + tenant, "Test tenant");
        user.setUsername("test-" + user.getId());
        db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')", user.getId(), tenant, user.getUsername(), "unused", "Test user");
        for (String role : user.getRoles()) db.update("INSERT INTO user_roles(user_id,role) VALUES (?,?)", user.getId(), role);
        for (UUID branch : user.getBranchIds()) {
            db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?) ON CONFLICT (id) DO NOTHING", branch, tenant, "test-" + branch, "Test branch");
            db.update("INSERT INTO user_branches(user_id,branch_id) VALUES (?,?)", user.getId(), branch);
        }
    }

    // MVC slices mock current-account lookup; PostgreSQL integration tests exercise the real lookup.
    @SuppressWarnings("unchecked")
    public static void mockCurrentUser(AuthenticatedSessionService sessions) {
        when(sessions.resolve(anyString(), any(Claims.class), nullable(UUID.class))).thenAnswer(call -> {
            Claims claims = call.getArgument(1);
            List<UUID> branches = ((List<String>) claims.get("branch_ids", List.class)).stream().map(UUID::fromString).toList();
            UUID requested = call.getArgument(2);
            UUID current = requested != null && branches.contains(requested) ? requested : branches.isEmpty() ? null : branches.get(0);
            return Optional.of(new TenantContext(UUID.fromString(claims.get("tenant_id", String.class)), branches, current,
                    UUID.fromString(claims.getSubject()), claims.get("username", String.class), claims.get("roles", List.class)));
        });
    }
}
