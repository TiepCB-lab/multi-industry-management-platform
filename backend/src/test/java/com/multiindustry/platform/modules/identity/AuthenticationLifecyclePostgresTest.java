package com.multiindustry.platform.modules.identity;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class AuthenticationLifecyclePostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder passwords;
    @Autowired com.multiindustry.platform.common.security.JwtTokenProvider tokens;
    UUID user;
    String username;
    final JsonMapper json = JsonMapper.builder().build();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry p) {
        p.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        p.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        p.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
    }

    @BeforeEach
    void setup() {
        UUID tenant = UUID.randomUUID();
        user = UUID.randomUUID();
        username = "f01-" + user;
        db.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE')", tenant, tenant.toString(), "F01 test");
        db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')", user, tenant, username, passwords.encode("test-password"), "F01 test");
        db.update("INSERT INTO user_roles(user_id,role) VALUES (?,'ROLE_STAFF')", user);
    }

    String login(String password, int expected) throws Exception {
        String body = json.writeValueAsString(java.util.Map.of("username", username, "password", password));
        return mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().is(expected)).andReturn().getResponse().getContentAsString();
    }

    @Test
    void loginLockoutPersistsAndResetsAfterExpiry() throws Exception {
        login("wrong", 400);
        login("wrong", 400);
        login("test-password", 200);
        assertEquals(0, db.queryForObject("SELECT failed_login_attempts FROM users WHERE id = ?", Integer.class, user));
        for (int i = 0; i < 5; i++) login("wrong", 400);
        var row = db.queryForMap("SELECT failed_login_attempts, locked_until > CURRENT_TIMESTAMP + interval '14 minutes' AND locked_until <= CURRENT_TIMESTAMP + interval '15 minutes' AS locked FROM users WHERE id = ?", user);
        assertEquals(5, row.get("failed_login_attempts"));
        assertEquals(true, row.get("locked"));
        login("test-password", 400);
        db.update("UPDATE users SET locked_until = CURRENT_TIMESTAMP - interval '1 second' WHERE id = ?", user);
        login("test-password", 200);
        assertEquals(0, db.queryForObject("SELECT failed_login_attempts FROM users WHERE id = ?", Integer.class, user));
        assertNull(db.queryForObject("SELECT locked_until FROM users WHERE id = ?", java.sql.Timestamp.class, user));
    }

    @Test
    void concurrentFailuresAreNotLost() throws Exception {
        try (var pool = Executors.newFixedThreadPool(5)) {
            var jobs = java.util.stream.IntStream.range(0, 5).mapToObj(i -> pool.submit(() -> { login("wrong", 400); return null; })).toList();
            for (var job : jobs) job.get(30, TimeUnit.SECONDS);
        }
        assertEquals(5, db.queryForObject("SELECT failed_login_attempts FROM users WHERE id = ?", Integer.class, user));
        assertEquals(true, db.queryForObject("SELECT locked_until > CURRENT_TIMESTAMP FROM users WHERE id = ?", Boolean.class, user));
    }

    @Test
    void currentPermissionsDisabledUserAndLogoutTakeEffect() throws Exception {
        var response = json.readTree(login("test-password", 200));
        assertTrue(response.has("expiresIn"));
        assertFalse(response.has("user"));
        String first = response.get("accessToken").asText();
        var claims = tokens.extractAllClaims(first);
        assertEquals(user.toString(), claims.getSubject());
        assertEquals(db.queryForObject("SELECT tenant_id FROM users WHERE id = ?", UUID.class, user).toString(), claims.get("tenant_id", String.class));
        assertTrue(claims.get("roles", java.util.List.class).contains("ROLE_STAFF"));
        assertTrue(response.get("expiresIn").asLong() > 0);
        String second = json.readTree(login("test-password", 200)).get("accessToken").asText();
        assertNotEquals(first, second);
        String authorization = "Bearer " + first;
        mvc.perform(get("/api/v1/auth/me").header("Authorization", authorization)).andExpect(status().isOk()).andExpect(jsonPath("$.roles[0]").value("ROLE_STAFF"));
        db.update("UPDATE user_roles SET role = 'ROLE_BUSINESS_OWNER' WHERE user_id = ?", user);
        mvc.perform(get("/api/v1/auth/me").header("Authorization", authorization)).andExpect(status().isOk()).andExpect(jsonPath("$.roles[0]").value("ROLE_BUSINESS_OWNER"));
        db.update("UPDATE users SET status = 'INACTIVE' WHERE id = ?", user);
        mvc.perform(get("/api/v1/auth/me").header("Authorization", authorization)).andExpect(status().isUnauthorized());
        login("test-password", 400);
        db.update("UPDATE users SET status = 'ACTIVE' WHERE id = ?", user);
        mvc.perform(post("/api/v1/auth/logout").header("Authorization", authorization)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", authorization)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + second)).andExpect(status().isOk());
    }

    @Test
    void authenticationContractKeepsFlatResponseAndSafeErrors() throws Exception {
        var loginResult = json.readTree(login("test-password", 200));
        assertEquals("Bearer", loginResult.get("tokenType").asText());
        assertEquals(86400, loginResult.get("expiresIn").asLong());
        for (String field : java.util.List.of("accessToken", "userId", "username", "fullName", "tenantId", "roles", "branchIds")) {
            assertTrue(loginResult.has(field), "Missing login field: " + field);
        }
        assertFalse(loginResult.has("user"));
        assertFalse(loginResult.has("expiresInSeconds"));
        String authorization = "Bearer " + loginResult.get("accessToken").asText();
        String profileBody = mvc.perform(get("/api/v1/auth/me").header("Authorization", authorization))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var profile = json.readTree(profileBody);
        for (String field : java.util.List.of("userId", "username", "fullName", "tenantId", "status", "roles", "branchIds")) {
            assertTrue(profile.has(field), "Missing profile field: " + field);
        }
        assertFalse(profile.has("password"));
        assertFalse(profile.has("passwordHash"));
        String badPassword = "wrong-test-password";
        String failureBody = login(badPassword, 400);
        var failure = json.readTree(failureBody);
        assertEquals("BUSINESS_RULE_VIOLATION", failure.get("code").asText());
        assertEquals(400, failure.get("status").asInt());
        assertFalse(failureBody.contains(badPassword));
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/auth/logout").header("Authorization", authorization)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", authorization)).andExpect(status().isUnauthorized());
    }

    @Test
    void changedBranchMembershipIsReadFromDatabase() throws Exception {
        UUID tenant = db.queryForObject("SELECT tenant_id FROM users WHERE id = ?", UUID.class, user);
        UUID branch = UUID.randomUUID();
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", branch, tenant, branch.toString(), "F01 branch");
        db.update("INSERT INTO user_branches(user_id,branch_id) VALUES (?,?)", user, branch);
        String token = "Bearer " + json.readTree(login("test-password", 200)).get("accessToken").asText();
        mvc.perform(get("/api/v1/auth/me").header("Authorization", token)).andExpect(status().isOk()).andExpect(jsonPath("$.branchIds[0]").value(branch.toString()));
        db.update("DELETE FROM user_branches WHERE user_id = ? AND branch_id = ?", user, branch);
        mvc.perform(get("/api/v1/auth/me").header("Authorization", token)).andExpect(status().isOk()).andExpect(jsonPath("$.branchIds").isEmpty());
    }
}
