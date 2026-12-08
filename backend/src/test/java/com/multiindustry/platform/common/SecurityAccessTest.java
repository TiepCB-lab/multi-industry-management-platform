package com.multiindustry.platform.common;

import com.multiindustry.platform.common.exception.GlobalExceptionHandler;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.JwtAuthenticationEntryPoint;
import com.multiindustry.platform.common.security.JwtAuthenticationFilter;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.common.security.SecurityConfig;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.identity.service.AuthService;
import com.multiindustry.platform.modules.identity.web.AuthController;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Bộ kiểm thử tự động toàn diện kiểm chứng 3 tiêu chí bảo mật (Trello Card:
 * AUTH-SCOPE):
 * 1. Token hết hạn bị từ chối (401 Unauthorized theo RFC 7807)
 * 2. Sai tenant không đọc được dữ liệu (404 Not Found theo ADR-007)
 * 3. Kiểm tra phân quyền RBAC cho các vai trò Staff, Manager, Owner (200 OK vs
 * 403 Forbidden)
 */
@WebMvcTest(controllers = { AuthController.class, SecurityAccessTest.TestRbacController.class, SecurityAccessTest.TestAdminController.class })
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        JwtAuthenticationEntryPoint.class,
        JwtTokenProvider.class,
        GlobalExceptionHandler.class,
        SecurityAccessTest.TestRbacController.class,
        SecurityAccessTest.TestAdminController.class
})
public class SecurityAccessTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private AuthService authService;

    @MockitoBean
    private com.multiindustry.platform.modules.identity.service.StaffAccountService staffAccounts;

    @MockitoBean
    private com.multiindustry.platform.common.security.AuthenticatedSessionService sessions;

    @org.junit.jupiter.api.BeforeEach
    void currentUsers() { SecurityTestFixtures.mockCurrentUser(sessions); }

    @Value("${jwt.secret:local_development_secret_change_before_deployment_256_bits_minimum}")
    private String jwtSecret;

    // =========================================================================
    // 1. KIỂM THỬ TIÊU CHÍ 1: Token hết hạn bị từ chối
    // =========================================================================

    @Test
    @DisplayName("1.1. Khi không gửi token tới endpoint được bảo vệ -> Trả về HTTP 401 Unauthorized")
    void shouldReturn401_WhenNoTokenProvided() throws Exception {
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.title").value("Chưa xác thực"));
    }

    @Test
    void authenticatedRequestForUnknownRouteReturns404() throws Exception {
        String token = jwtTokenProvider.generateToken(createTestUser("staff_missing", Set.of("ROLE_STAFF")));
        mockMvc.perform(get("/api/v1/no-such-endpoint").header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    @DisplayName("1.2. Khi gửi token đã hết hạn -> Trả về HTTP 401 Unauthorized")
    void shouldReturn401_WhenTokenIsExpired() throws Exception {
        // Sinh một token có thời gian hết hạn nằm trong quá khứ (1 giờ trước)
        String expiredToken = Jwts.builder()
                .subject(UUID.randomUUID().toString())
                .claim("username", "expired_user")
                .claim("tenant_id", UUID.randomUUID().toString())
                .claim("roles", List.of("ROLE_STAFF"))
                .issuedAt(new Date(System.currentTimeMillis() - 7200_000))
                .expiration(new Date(System.currentTimeMillis() - 3600_000))
                .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)), Jwts.SIG.HS256)
                .compact();

        mockMvc.perform(get("/api/v1/auth/me")
                .header("Authorization", "Bearer " + expiredToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.title").value("Chưa xác thực"));
    }

    // =========================================================================
    // 2. KIỂM THỬ TIÊU CHÍ 2: Sai tenant không đọc được
    // =========================================================================

    @Test
    @DisplayName("2.1. Khi token hợp lệ nhưng cố đọc dữ liệu không thuộc Tenant của mình -> Trả về HTTP 404 (ADR-007)")
    void shouldReturn404_WhenAccessingResourceOfDifferentTenant() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID tenantA = UUID.randomUUID();

        // Tạo user thuộc Tenant A và cấp token mang Tenant A
        User userInTenantA = User.builder()
                .tenantId(tenantA)
                .username("staff_a")
                .fullName("Staff Tenant A")
                .status("ACTIVE")
                .roles(Set.of("ROLE_STAFF"))
                .build();
        userInTenantA.setId(userId);

        String tokenTenantA = jwtTokenProvider.generateToken(userInTenantA);

        // Giả lập AuthService: Khi tìm user trong Tenant A, hệ thống không thấy (vì
        // user thuộc Tenant B)
        // Ném ResourceNotFoundException -> GlobalExceptionHandler chuyển thành HTTP 404
        // (ADR-007)
        when(authService.getCurrentUserProfile(userId, tenantA))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy thông tin tài khoản người dùng"));

        mockMvc.perform(get("/api/v1/auth/me")
                .header("Authorization", "Bearer " + tokenTenantA))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.title").value("Không tìm thấy tài nguyên"));
    }

    // =========================================================================
    // 3. KIỂM THỬ TIÊU CHÍ 3: Test quyền Staff / Manager / Owner (RBAC)
    // =========================================================================

    @Test
    @DisplayName("3.1. Staff truy cập đúng quyền nhân viên -> Trả về HTTP 200 OK")
    void shouldAllowAccess_WhenStaffAccessesStaffEndpoint() throws Exception {
        User staffUser = createTestUser("staff_user", Set.of("ROLE_STAFF"));
        String token = jwtTokenProvider.generateToken(staffUser);

        mockMvc.perform(get("/api/v1/test-rbac/staff")
                .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("3.2. Staff cố tình gọi API của Quản lý chi nhánh -> Bị chặn với HTTP 403 Forbidden")
    void shouldDenyAccess_WhenStaffAccessesManagerEndpoint() throws Exception {
        User staffUser = createTestUser("staff_user", Set.of("ROLE_STAFF"));
        String token = jwtTokenProvider.generateToken(staffUser);

        mockMvc.perform(get("/api/v1/test-rbac/manager")
                .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("3.3. Branch Manager truy cập đúng quyền quản lý -> Trả về HTTP 200 OK")
    void shouldAllowAccess_WhenManagerAccessesManagerEndpoint() throws Exception {
        User managerUser = createTestUser("manager_user", Set.of("ROLE_BRANCH_MANAGER"));
        String token = jwtTokenProvider.generateToken(managerUser);

        mockMvc.perform(get("/api/v1/test-rbac/manager")
                .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("3.4. Business Owner truy cập đúng quyền chủ doanh nghiệp -> Trả về HTTP 200 OK")
    void shouldAllowAccess_WhenOwnerAccessesOwnerEndpoint() throws Exception {
        User ownerUser = createTestUser("owner_user", Set.of("ROLE_BUSINESS_OWNER"));
        String token = jwtTokenProvider.generateToken(ownerUser);

        mockMvc.perform(get("/api/v1/test-rbac/owner")
                .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void adminRoutesRequireAdminAndAdminCannotUseBusinessRoutes() throws Exception {
        for (String role : List.of("ROLE_BUSINESS_OWNER", "ROLE_BRANCH_MANAGER", "ROLE_CASHIER")) {
            String token = jwtTokenProvider.generateToken(createTestUser("business_" + role, Set.of(role)));
            mockMvc.perform(get("/api/v1/admin/test").header("Authorization", "Bearer " + token)).andExpect(status().isForbidden());
        }
        String admin = jwtTokenProvider.generateToken(createTestUser("admin", Set.of("ROLE_SYSTEM_ADMIN", "ROLE_BUSINESS_OWNER")));
        mockMvc.perform(get("/api/v1/admin/test").header("Authorization", "Bearer " + admin)).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/test-rbac/owner").header("Authorization", "Bearer " + admin)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/test")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/test-rbac/staff")).andExpect(status().isUnauthorized());
    }

    @Test
    void forcedPasswordChangeBlocksBusinessAndAdminApisButAllowsAuthEndpoints() throws Exception {
        User owner = createTestUser("must_change_owner", Set.of("ROLE_BUSINESS_OWNER"));
        String token = jwtTokenProvider.generateToken(owner);
        when(sessions.resolve(org.mockito.ArgumentMatchers.eq(token), org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.nullable(UUID.class)))
                .thenReturn(java.util.Optional.of(new com.multiindustry.platform.common.security.TenantContext(
                        owner.getTenantId(), List.of(), null, owner.getId(), owner.getUsername(),
                        List.of("ROLE_BUSINESS_OWNER"), true)));
        when(authService.getCurrentUserProfile(owner.getId(), owner.getTenantId()))
                .thenReturn(com.multiindustry.platform.modules.identity.dto.UserProfileResponse.builder()
                        .userId(owner.getId()).username(owner.getUsername()).fullName(owner.getFullName())
                        .status("ACTIVE").tenantId(owner.getTenantId()).roles(Set.of("ROLE_BUSINESS_OWNER"))
                        .branchIds(Set.of()).build());

        mockMvc.perform(get("/api/v1/test-rbac/owner").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PASSWORD_CHANGE_REQUIRED"));
        mockMvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/v1/auth/password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"oldpass12\",\"newPassword\":\"newpass12\"}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/auth/logout")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
    }

    @RestController
    @RequestMapping("/api/v1/admin")
    static class TestAdminController {
        @GetMapping("/test")
        public ResponseEntity<String> test() { return ResponseEntity.ok("Admin OK"); }
    }

    // --- Helper tạo User thử nghiệm ---
    private User createTestUser(String username, Set<String> roles) {
        User user = User.builder()
                .tenantId(UUID.randomUUID())
                .username(username)
                .fullName("Test User " + username)
                .status("ACTIVE")
                .roles(roles)
                .build();
        user.setId(UUID.randomUUID());
        return user;
    }

    // --- Controller giả lập phục vụ kiểm thử phân quyền RBAC ---
    @RestController
    @RequestMapping("/api/v1/test-rbac")
    static class TestRbacController {

        @GetMapping("/staff")
        @PreAuthorize("hasRole('STAFF')")
        public ResponseEntity<String> staffOnly() {
            return ResponseEntity.ok("Staff OK");
        }

        @GetMapping("/manager")
        @PreAuthorize("hasRole('BRANCH_MANAGER')")
        public ResponseEntity<String> managerOnly() {
            return ResponseEntity.ok("Manager OK");
        }

        @GetMapping("/owner")
        @PreAuthorize("hasRole('BUSINESS_OWNER')")
        public ResponseEntity<String> ownerOnly() {
            return ResponseEntity.ok("Owner OK");
        }
    }
}
