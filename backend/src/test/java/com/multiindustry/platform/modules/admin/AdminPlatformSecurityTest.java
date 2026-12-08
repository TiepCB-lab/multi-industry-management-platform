package com.multiindustry.platform.modules.admin;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.multiindustry.platform.common.SecurityTestFixtures;
import com.multiindustry.platform.common.exception.GlobalExceptionHandler;
import com.multiindustry.platform.common.security.AuthenticatedSessionService;
import com.multiindustry.platform.common.security.JwtAuthenticationEntryPoint;
import com.multiindustry.platform.common.security.JwtAuthenticationFilter;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.common.security.SecurityConfig;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.DashboardResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.HealthResponse;
import com.multiindustry.platform.modules.admin.service.AdminAuditService;
import com.multiindustry.platform.modules.admin.service.AdminPlatformService;
import com.multiindustry.platform.modules.admin.web.AdminPlatformController;
import com.multiindustry.platform.modules.identity.domain.User;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = { AdminPlatformController.class })
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        JwtAuthenticationEntryPoint.class,
        JwtTokenProvider.class,
        GlobalExceptionHandler.class
})
class AdminPlatformSecurityTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JwtTokenProvider tokens;

    @MockitoBean
    AuthenticatedSessionService sessions;

    @MockitoBean
    AdminPlatformService platform;

    @MockitoBean
    AdminAuditService audit;

    @BeforeEach
    void setup() {
        SecurityTestFixtures.mockCurrentUser(sessions);
    }

    @Test
    void nonAdminRolesAreForbiddenAndUnauthenticatedAreUnauthorized() throws Exception {
        mvc.perform(get("/api/v1/admin/dashboard")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/health")).andExpect(status().isUnauthorized());

        for (String role : List.of("ROLE_BUSINESS_OWNER", "ROLE_BRANCH_MANAGER", "ROLE_CASHIER", "ROLE_STAFF")) {
            String token = tokenFor("user_" + role, Set.of(role));
            mvc.perform(get("/api/v1/admin/dashboard").header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/admin/tenants").header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/admin/owners").header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/admin/audit").header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
            mvc.perform(get("/api/v1/admin/health").header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void systemAdminCanAccessDashboardAndHealthAndValidationRejectsBlankPayload() throws Exception {
        String adminToken = tokenFor("sysadmin", Set.of("ROLE_SYSTEM_ADMIN"));
        when(platform.getDashboard()).thenReturn(new DashboardResponse(
                3, 2, 1, 0, Map.of("FNB_RESTAURANT", 1L, "ENTERTAINMENT_BILLIARDS", 1L, "ENTERTAINMENT_KARAOKE", 1L),
                3, 2, 1, 0, 5, 4, 12));
        when(platform.getHealth()).thenReturn(new HealthResponse("UP", "UP", 22, "V22", 120L, OffsetDateTime.now()));

        mvc.perform(get("/api/v1/admin/dashboard").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalTenants").value(3))
                .andExpect(jsonPath("$.activeTenants").value(2));

        mvc.perform(get("/api/v1/admin/health").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.latestMigrationVersion").value("V22"));

        mvc.perform(post("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"\",\"name\":\"\",\"industryType\":null}"))
                .andExpect(status().isBadRequest());
    }

    private String tokenFor(String username, Set<String> roles) {
        User user = User.builder()
                .tenantId(UUID.randomUUID())
                .username(username)
                .fullName(username)
                .status("ACTIVE")
                .roles(roles)
                .build();
        user.setId(UUID.randomUUID());
        return tokens.generateToken(user, List.of());
    }
}
