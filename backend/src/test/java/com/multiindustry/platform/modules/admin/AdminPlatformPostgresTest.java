package com.multiindustry.platform.modules.admin;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class AdminPlatformPostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired UserRepository users;
    @Autowired JwtTokenProvider tokens;
    @Autowired jakarta.persistence.EntityManager entityManager;

    private final JsonMapper json = JsonMapper.builder().build();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        properties.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        properties.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
    }

    private String adminToken() {
        UUID adminId = db.queryForObject(
                "SELECT user_id FROM user_roles WHERE role IN ('ROLE_SYSTEM_ADMIN','SYSTEM_ADMIN') LIMIT 1",
                UUID.class);
        db.update("UPDATE users SET status='ACTIVE', must_change_password=FALSE WHERE id=?", adminId);
        return tokens.generateToken(users.findById(adminId).orElseThrow(), List.of());
    }

    @Test
    @Transactional
    void provisionThreeIndustriesRejectEntertainmentAndRollbackOnDuplicate() throws Exception {
        String token = adminToken();
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        for (String industry : List.of("FNB_RESTAURANT", "ENTERTAINMENT_BILLIARDS", "ENTERTAINMENT_KARAOKE")) {
            String tag = industry.substring(industry.length() - 4).toLowerCase();
            String code = "t-" + tag + "-" + suffix;
            String ownerUser = "own-" + tag + "-" + suffix;
            mvc.perform(post("/api/v1/admin/tenants")
                            .header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"code":"%s","name":"Doanh nghiep %s","industryType":"%s",
                                     "ownerFullName":"Chu %s","ownerUsername":"%s",
                                     "ownerEmail":"%s@example.com","ownerPassword":"InitPassword123"}
                                    """.formatted(code, industry, industry, industry, ownerUser, ownerUser)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.tenant.code").value(code))
                    .andExpect(jsonPath("$.tenant.industryType").value(industry))
                    .andExpect(jsonPath("$.tenant.branchCount").value(0))
                    .andExpect(jsonPath("$.owner.username").value(ownerUser))
                    .andExpect(jsonPath("$.owner.mustChangePassword").value(true))
                    .andExpect(jsonPath("$.owner.passwordHash").doesNotExist());
        }

        // Reject legacy ENTERTAINMENT
        mvc.perform(post("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code":"ent-%s","name":"Legacy Ent","industryType":"ENTERTAINMENT",
                                 "ownerFullName":"Owner","ownerUsername":"ent-own-%s",
                                 "ownerPassword":"InitPassword123"}
                                """.formatted(suffix, suffix)))
                .andExpect(status().isBadRequest());

        // Duplicate username must fail with 409 and NOT create orphan tenant
        String dupTenantCode = "orphan-" + suffix;
        mvc.perform(post("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code":"%s","name":"Orphan Check","industryType":"FNB_RESTAURANT",
                                 "ownerFullName":"Dup Owner","ownerUsername":"own-rant-%s",
                                 "ownerPassword":"InitPassword123"}
                                """.formatted(dupTenantCode, suffix)))
                .andExpect(status().isConflict());
        assertEquals(0, db.queryForObject("SELECT count(*) FROM tenants WHERE code = ?", Integer.class, dupTenantCode));

        // Duplicate tenant code must fail with 409
        mvc.perform(post("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code":"t-rant-%s","name":"Dup Code","industryType":"FNB_RESTAURANT",
                                 "ownerFullName":"New Owner","ownerUsername":"unique-own-%s",
                                 "ownerPassword":"InitPassword123"}
                                """.formatted(suffix, suffix)))
                .andExpect(status().isConflict());
        assertEquals(0, db.queryForObject("SELECT count(*) FROM users WHERE username = ?", Integer.class, "unique-own-" + suffix));
    }

    @Test
    @Transactional
    void provisionedOwnerForcedPasswordChangeThenCreatesFirstBranch() throws Exception {
        String adminJwt = adminToken();
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String username = "onboard-" + suffix;

        mvc.perform(post("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code":"onb-%s","name":"Quan Moi","industryType":"FNB_RESTAURANT",
                                 "ownerFullName":"Nguyen Moi","ownerUsername":"%s",
                                 "ownerPassword":"TempPass123!"}
                                """.formatted(suffix, username)))
                .andExpect(status().isCreated());

        // Login returns mustChangePassword = true
        String loginBody = mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"TempPass123!\"}".formatted(username)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true))
                .andReturn().getResponse().getContentAsString();
        String initialToken = json.readTree(loginBody).get("accessToken").asString();

        // Non-auth endpoints are blocked with 403 PASSWORD_CHANGE_REQUIRED
        mvc.perform(get("/api/v1/branches").header("Authorization", "Bearer " + initialToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PASSWORD_CHANGE_REQUIRED"));

        // /auth/me is allowed and reports mustChangePassword=true
        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + initialToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true));

        // Reject reusing the same password during forced change
        mvc.perform(put("/api/v1/auth/password")
                        .header("Authorization", "Bearer " + initialToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"TempPass123!\",\"newPassword\":\"TempPass123!\"}"))
                .andExpect(status().isBadRequest());

        // Change password succeeds, clears flag, and revokes old token
        mvc.perform(put("/api/v1/auth/password")
                        .header("Authorization", "Bearer " + initialToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"TempPass123!\",\"newPassword\":\"BrandNewPass456!\"}"))
                .andExpect(status().isNoContent());

        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + initialToken))
                .andExpect(status().isUnauthorized());

        // Re-login with new password succeeds with mustChangePassword=false and can create first branch
        String reloginBody = mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"BrandNewPass456!\"}".formatted(username)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(false))
                .andReturn().getResponse().getContentAsString();
        String activeToken = json.readTree(reloginBody).get("accessToken").asString();

        mvc.perform(post("/api/v1/branches")
                        .header("Authorization", "Bearer " + activeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"CN1\",\"name\":\"Chi nhanh dau tien\",\"isActive\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("CN1"));
    }

    private record ProvisionedFixture(UUID tenantId, UUID ownerId, String ownerUsername) {
    }

    private ProvisionedFixture provisionSampleTenant(String adminJwt, String prefix) throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String ownerUser = prefix + "-own-" + suffix;
        String created = mvc.perform(post("/api/v1/admin/tenants")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code":"%s-%s","name":"Tenant %s","industryType":"ENTERTAINMENT_BILLIARDS",
                                 "ownerFullName":"Owner One","ownerUsername":"%s",
                                 "ownerEmail":"one@example.com","ownerPassword":"FirstPass123"}
                                """.formatted(prefix, suffix, prefix, ownerUser)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode createdJson = json.readTree(created);
        UUID tenantId = UUID.fromString(createdJson.get("tenant").get("id").asString());
        UUID ownerId = UUID.fromString(createdJson.get("owner").get("id").asString());
        db.update("UPDATE users SET must_change_password = FALSE WHERE id = ?", ownerId);
        entityManager.flush();
        entityManager.clear();
        return new ProvisionedFixture(tenantId, ownerId, ownerUser);
    }

    @Test
    @Transactional
    void ownerLifecycleDeactivateActivateUnlockAndPasswordReset() throws Exception {
        String adminJwt = adminToken();
        ProvisionedFixture fixture = provisionSampleTenant(adminJwt, "life");

        String ownerToken = json.readTree(mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"FirstPass123\"}".formatted(fixture.ownerUsername())))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
                .get("accessToken").asString();

        mvc.perform(patch("/api/v1/admin/owners/" + fixture.ownerId())
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Owner Updated\",\"email\":\"updated@example.com\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Owner Updated"))
                .andExpect(jsonPath("$.email").value("updated@example.com"));

        // Deactivate revokes JWT immediately; reactivate does NOT restore old JWT
        mvc.perform(post("/api/v1/admin/owners/" + fixture.ownerId() + "/deactivate")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INACTIVE"));
        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/v1/admin/owners/" + fixture.ownerId() + "/activate")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isUnauthorized());

        // Lockout & Admin Unlock
        db.update("UPDATE users SET failed_login_attempts = 5, locked_until = CURRENT_TIMESTAMP + INTERVAL '15 minutes' WHERE id = ?", fixture.ownerId());
        entityManager.flush();
        entityManager.clear();
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"FirstPass123\"}".formatted(fixture.ownerUsername())))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/admin/owners/" + fixture.ownerId() + "/unlock")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locked").value(false));
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"FirstPass123\"}".formatted(fixture.ownerUsername())))
                .andExpect(status().isOk());

        // Reset password forces mustChangePassword = true
        mvc.perform(post("/api/v1/admin/owners/" + fixture.ownerId() + "/reset-password")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"UltraSecretReset#987\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"UltraSecretReset#987\"}".formatted(fixture.ownerUsername())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mustChangePassword").value(true));
    }

    @Test
    @Transactional
    void tenantRenameSuspensionSystemExclusionAndFilters() throws Exception {
        String adminJwt = adminToken();
        ProvisionedFixture fixture = provisionSampleTenant(adminJwt, "ten");

        mvc.perform(patch("/api/v1/admin/tenants/" + fixture.tenantId())
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Renamed Billiards Club\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Renamed Billiards Club"));

        mvc.perform(post("/api/v1/admin/tenants/" + fixture.tenantId() + "/suspend")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUSPENDED"));
        mvc.perform(post("/api/v1/admin/tenants/" + fixture.tenantId() + "/activate")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        UUID systemId = db.queryForObject("SELECT id FROM tenants WHERE is_system", UUID.class);
        mvc.perform(get("/api/v1/admin/tenants/" + systemId).header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isNotFound());
        String listBody = mvc.perform(get("/api/v1/admin/tenants?size=100").header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertFalse(listBody.contains(systemId.toString()));

        mvc.perform(get("/api/v1/admin/tenants?search=Renamed Billiards&industry=ENTERTAINMENT_BILLIARDS&status=ACTIVE")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/v1/admin/owners").header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray());
        mvc.perform(get("/api/v1/admin/owners?search=" + fixture.ownerUsername() + "&status=ACTIVE&tenantId=" + fixture.tenantId())
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    @Transactional
    void auditLogSanitizationDashboardAndHealth() throws Exception {
        String adminJwt = adminToken();
        ProvisionedFixture fixture = provisionSampleTenant(adminJwt, "aud");
        String secretResetPass = "UltraSecretReset#987";

        String ownerToken = json.readTree(mvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"%s\",\"password\":\"FirstPass123\"}".formatted(fixture.ownerUsername())))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString())
                .get("accessToken").asString();
        mvc.perform(get("/api/v1/admin/dashboard").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isForbidden());

        mvc.perform(post("/api/v1/admin/owners/" + fixture.ownerId() + "/reset-password")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newPassword\":\"" + secretResetPass + "\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/v1/admin/tenants/" + fixture.tenantId() + "/suspend")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/admin/audit").header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray());
        String auditBody = mvc.perform(get("/api/v1/admin/audit?tenantId=" + fixture.tenantId() + "&size=50")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").isNumber())
                .andReturn().getResponse().getContentAsString();
        mvc.perform(get("/api/v1/admin/audit?action=TENANT_PROVISION&outcome=SUCCESS&tenantId=" + fixture.tenantId())
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        assertTrue(auditBody.contains("TENANT_PROVISION") && auditBody.contains("OWNER_RESET_PASSWORD")
                && auditBody.contains("TENANT_SUSPEND") && auditBody.contains("ADMIN_ACCESS_DENIED"));
        assertFalse(auditBody.contains(secretResetPass) || auditBody.contains("FirstPass123"));

        mvc.perform(get("/api/v1/admin/dashboard").header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalTenants").isNumber())
                .andExpect(jsonPath("$.tenantsByIndustry.ENTERTAINMENT_BILLIARDS").isNumber());

        String expectedMigration = db.queryForObject(
                "SELECT 'V' || version FROM flyway_schema_history WHERE success = TRUE AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1",
                String.class);
        assertNotNull(expectedMigration);
        assertTrue(expectedMigration.matches("^V\\d+$"));

        String healthBody = mvc.perform(get("/api/v1/admin/health").header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.databaseStatus").value("UP"))
                .andExpect(jsonPath("$.latestMigrationVersion").value(expectedMigration))
                .andReturn().getResponse().getContentAsString();
        assertFalse(healthBody.contains("jdbc:"));
    }

    @Test
    void concurrentDuplicateProvisionAndOwnerProvisionAllowAtMostOne() throws Exception {
        String database = db.queryForObject("SELECT current_database()", String.class);
        assertNotNull(database);
        assertTrue(database.endsWith("_test"), "Concurrency test requires a dedicated _test database");

        String adminJwt = adminToken();
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String code = "race-" + suffix;
        UUID ownerlessTenant = UUID.randomUUID();
        db.update("INSERT INTO tenants(id,code,name,industry_type,status,is_system) VALUES (?,?,?,'ENTERTAINMENT_KARAOKE','ACTIVE',false)",
                ownerlessTenant, "ownless-" + suffix, "Ownerless Tenant");

        try (var pool = Executors.newFixedThreadPool(2)) {
            // 1. Concurrent tenant provisioning with same code
            CountDownLatch start1 = new CountDownLatch(1);
            var t1 = pool.submit(() -> {
                start1.await();
                return mvc.perform(post("/api/v1/admin/tenants")
                                .header("Authorization", "Bearer " + adminJwt)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("""
                                        {"code":"%s","name":"Race A","industryType":"FNB_RESTAURANT",
                                         "ownerFullName":"Owner A","ownerUsername":"race-u1-%s",
                                         "ownerPassword":"RacePassword123"}
                                        """.formatted(code, suffix)))
                        .andReturn().getResponse().getStatus();
            });
            var t2 = pool.submit(() -> {
                start1.await();
                return mvc.perform(post("/api/v1/admin/tenants")
                                .header("Authorization", "Bearer " + adminJwt)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("""
                                        {"code":"%s","name":"Race B","industryType":"FNB_RESTAURANT",
                                         "ownerFullName":"Owner B","ownerUsername":"race-u2-%s",
                                         "ownerPassword":"RacePassword123"}
                                        """.formatted(code, suffix)))
                        .andReturn().getResponse().getStatus();
            });
            start1.countDown();
            int s1 = t1.get(20, TimeUnit.SECONDS);
            int s2 = t2.get(20, TimeUnit.SECONDS);
            assertEquals(List.of(201, 409), List.of(s1, s2).stream().sorted().toList());
            assertEquals(1, db.queryForObject("SELECT count(*) FROM tenants WHERE code = ?", Integer.class, code));

            // 2. Concurrent owner provisioning on ownerless tenant
            CountDownLatch start2 = new CountDownLatch(1);
            var o1 = pool.submit(() -> {
                start2.await();
                return mvc.perform(post("/api/v1/admin/tenants/" + ownerlessTenant + "/owners")
                                .header("Authorization", "Bearer " + adminJwt)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("""
                                        {"fullName":"Own A","username":"race-o1-%s","password":"RacePassword123"}
                                        """.formatted(suffix)))
                        .andReturn().getResponse().getStatus();
            });
            var o2 = pool.submit(() -> {
                start2.await();
                return mvc.perform(post("/api/v1/admin/tenants/" + ownerlessTenant + "/owners")
                                .header("Authorization", "Bearer " + adminJwt)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("""
                                        {"fullName":"Own B","username":"race-o2-%s","password":"RacePassword123"}
                                        """.formatted(suffix)))
                        .andReturn().getResponse().getStatus();
            });
            start2.countDown();
            int os1 = o1.get(20, TimeUnit.SECONDS);
            int os2 = o2.get(20, TimeUnit.SECONDS);
            assertEquals(List.of(201, 409), List.of(os1, os2).stream().sorted().toList());
            assertEquals(1, db.queryForObject("SELECT count(*) FROM users WHERE tenant_id = ?", Integer.class, ownerlessTenant));

            // Verify FAILURE audit record persisted independently even after rollback
            assertTrue(db.queryForObject(
                    "SELECT count(*) FROM admin_audit_logs WHERE outcome = 'FAILURE' AND action IN ('TENANT_PROVISION','OWNER_PROVISION')",
                    Integer.class) >= 2);
        } finally {
            db.update("DELETE FROM admin_audit_logs WHERE target_tenant_id = ? OR target_tenant_id IN (SELECT id FROM tenants WHERE code = ?) OR action IN ('TENANT_PROVISION','OWNER_PROVISION')",
                    ownerlessTenant, code);
            db.update("DELETE FROM users WHERE tenant_id = ? OR tenant_id IN (SELECT id FROM tenants WHERE code = ?)", ownerlessTenant, code);
            db.update("DELETE FROM tenants WHERE id = ? OR code = ?", ownerlessTenant, code);
        }
    }
}
