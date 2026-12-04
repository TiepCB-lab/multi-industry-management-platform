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
        String first = response.get("accessToken").asString();
        var claims = tokens.extractAllClaims(first);
        assertEquals(user.toString(), claims.getSubject());
        assertEquals(db.queryForObject("SELECT tenant_id FROM users WHERE id = ?", UUID.class, user).toString(), claims.get("tenant_id", String.class));
        assertTrue(claims.get("roles", java.util.List.class).contains("ROLE_STAFF"));
        assertTrue(response.get("expiresIn").asLong() > 0);
        String second = json.readTree(login("test-password", 200)).get("accessToken").asString();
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
        assertEquals("Bearer", loginResult.get("tokenType").asString());
        assertEquals(86400, loginResult.get("expiresIn").asLong());
        for (String field : java.util.List.of("accessToken", "userId", "username", "fullName", "tenantId", "roles", "branchIds")) {
            assertTrue(loginResult.has(field), "Missing login field: " + field);
        }
        assertFalse(loginResult.has("user"));
        assertFalse(loginResult.has("expiresInSeconds"));
        String authorization = "Bearer " + loginResult.get("accessToken").asString();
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
        assertEquals("BUSINESS_RULE_VIOLATION", failure.get("code").asString());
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
        String token = "Bearer " + json.readTree(login("test-password", 200)).get("accessToken").asString();
        mvc.perform(get("/api/v1/auth/me").header("Authorization", token)).andExpect(status().isOk()).andExpect(jsonPath("$.branchIds[0]").value(branch.toString()));
        db.update("DELETE FROM user_branches WHERE user_id = ? AND branch_id = ?", user, branch);
        mvc.perform(get("/api/v1/resources").param("branchId", branch.toString()).header("Authorization", token).header("X-Branch-Id", branch.toString())).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", token)).andExpect(status().isOk()).andExpect(jsonPath("$.branchIds").isEmpty());
    }

    @Test
    void changingBranchIdDoesNotGrantResourceAccess() throws Exception {
        UUID tenant = db.queryForObject("SELECT tenant_id FROM users WHERE id = ?", UUID.class, user);
        UUID allowed = UUID.randomUUID();
        UUID denied = UUID.randomUUID();
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", allowed, tenant, allowed.toString(), "Allowed");
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", denied, tenant, denied.toString(), "Denied");
        db.update("INSERT INTO user_branches(user_id,branch_id) VALUES (?,?)", user, allowed);
        String token = "Bearer " + json.readTree(login("test-password", 200)).get("accessToken").asString();
        mvc.perform(get("/api/v1/resources").param("branchId", denied.toString())
                .header("X-Branch-Id", denied.toString()).header("Authorization", token))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/resources").param("branchId", allowed.toString())
                .header("X-Branch-Id", denied.toString()).header("Authorization", token))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/resources").param("branchId", allowed.toString())
                .header("X-Branch-Id", "not-a-uuid").header("Authorization", token)).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/orders").contentType(MediaType.APPLICATION_JSON).content("{}")
                .header("X-Branch-Id", denied.toString()).header("Authorization", token)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/resources").param("branchId", allowed.toString())
                .header("X-Branch-Id", allowed.toString()).header("Authorization", token)).andExpect(status().isOk());
    }

    @Test
    void ownerCreatesScopedStaffAccountsAndOthersCannot() throws Exception {
        UUID tenant = db.queryForObject("SELECT tenant_id FROM users WHERE id = ?", UUID.class, user);
        UUID branch = UUID.randomUUID();
        UUID otherTenant = UUID.randomUUID();
        UUID foreign = UUID.randomUUID();
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", branch, tenant, branch.toString(), "Staff branch");
        db.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE')", otherTenant, otherTenant.toString(), "Other");
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", foreign, otherTenant, foreign.toString(), "Other branch");
        db.update("INSERT INTO user_branches(user_id,branch_id) VALUES (?,?)", user, branch);
        String staffToken = "Bearer " + json.readTree(login("test-password", 200)).get("accessToken").asString();
        String newLogin = "staff-" + UUID.randomUUID();
        String password = "temporary-password";
        var payload = new java.util.HashMap<String, Object>();
        payload.put("username", newLogin); payload.put("fullName", "Test staff"); payload.put("password", password);
        payload.put("role", "ROLE_CASHIER"); payload.put("branchIds", java.util.List.of(branch));
        mvc.perform(post("/api/v1/staff-accounts").header("Authorization", staffToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isForbidden());
        db.update("UPDATE user_roles SET role = 'ROLE_BUSINESS_OWNER' WHERE user_id = ?", user);
        String created = mvc.perform(post("/api/v1/staff-accounts").header("Authorization", staffToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        assertFalse(created.contains(password));
        assertTrue(passwords.matches(password, db.queryForObject("SELECT password_hash FROM users WHERE username = ?", String.class, newLogin)));
        var credentials = json.writeValueAsString(java.util.Map.of("username", newLogin, "password", password));
        String staffResponse = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(credentials)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertEquals(branch.toString(), json.readTree(staffResponse).get("branchIds").get(0).asString());
        mvc.perform(post("/api/v1/staff-accounts").header("Authorization", staffToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isConflict());
        payload.put("username", "manager-" + UUID.randomUUID()); payload.put("role", "ROLE_BRANCH_MANAGER"); payload.put("branchIds", java.util.List.of(foreign));
        mvc.perform(post("/api/v1/staff-accounts").header("Authorization", staffToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isBadRequest());
        payload.put("branchIds", java.util.List.of(branch));
        mvc.perform(post("/api/v1/staff-accounts").header("Authorization", staffToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isCreated());
        var managerCredentials = json.writeValueAsString(java.util.Map.of("username", payload.get("username"), "password", password));
        String managerResponse = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(managerCredentials)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String managerToken = "Bearer " + json.readTree(managerResponse).get("accessToken").asString();
        assertEquals("ROLE_BRANCH_MANAGER", json.readTree(managerResponse).get("roles").get(0).asString());
        mvc.perform(get("/api/v1/staff-accounts").header("Authorization", managerToken)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/v1/staff-accounts").header("Authorization", staffToken)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3));
        payload.put("username", "managed-" + UUID.randomUUID()); payload.put("role", "ROLE_CASHIER");
        mvc.perform(post("/api/v1/staff-accounts").header("Authorization", managerToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isCreated());
        payload.put("username", "forbidden-" + UUID.randomUUID()); payload.put("role", "ROLE_BRANCH_MANAGER");
        mvc.perform(post("/api/v1/staff-accounts").header("Authorization", managerToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isNotFound());
        payload.put("role", "ROLE_CASHIER"); payload.put("branchIds", java.util.List.of(foreign));
        mvc.perform(post("/api/v1/staff-accounts").header("Authorization", managerToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isNotFound());
        payload.put("username", "owner-" + UUID.randomUUID()); payload.put("role", "ROLE_BUSINESS_OWNER");
        mvc.perform(post("/api/v1/staff-accounts").header("Authorization", staffToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(payload))).andExpect(status().isBadRequest());
    }

    @Test
    void staffLifecycleEnforcesTenantPermissionsAndInvalidatesSessions() throws Exception {
        UUID tenant = db.queryForObject("SELECT tenant_id FROM users WHERE id = ?", UUID.class, user);
        UUID branch = UUID.randomUUID();
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", branch, tenant, branch.toString(), "Lifecycle branch");
        db.update("INSERT INTO user_branches(user_id,branch_id) VALUES (?,?)", user, branch);
        db.update("UPDATE user_roles SET role='ROLE_BUSINESS_OWNER' WHERE user_id = ?", user);
        String owner = "Bearer " + json.readTree(login("test-password", 200)).get("accessToken").asString();
        String employee = "employee-" + UUID.randomUUID();
        var create = java.util.Map.of("username", employee, "fullName", "Employee", "password", "password-one", "role", "ROLE_CASHIER", "branchIds", java.util.List.of(branch));
        String body = mvc.perform(post("/api/v1/staff-accounts").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(create))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String employeeId = json.readTree(body).get("id").asString();
        var outsider = com.multiindustry.platform.modules.identity.domain.User.builder().tenantId(UUID.randomUUID()).username("outside").fullName("Outside").status("ACTIVE").roles(java.util.Set.of("ROLE_BUSINESS_OWNER")).branchIds(java.util.Set.of()).build();
        outsider.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, outsider);
        String outsiderToken = "Bearer " + tokens.generateToken(outsider);
        var initial = json.writeValueAsString(java.util.Map.of("username", employee, "password", "password-one"));
        String token = "Bearer " + json.readTree(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(initial)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asString();
        var update = java.util.Map.of("role", "ROLE_BRANCH_MANAGER", "status", "ACTIVE", "branchIds", java.util.List.of());
        mvc.perform(put("/api/v1/staff-accounts/" + employeeId).header("Authorization", outsiderToken).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(update))).andExpect(status().isNotFound());
        mvc.perform(put("/api/v1/staff-accounts/" + employeeId + "/password").header("Authorization", outsiderToken).contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"password-two\"}")).andExpect(status().isNotFound());
        mvc.perform(put("/api/v1/staff-accounts/" + employeeId).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(update))).andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/staff-accounts/" + UUID.randomUUID()).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(update))).andExpect(status().isNotFound());
        mvc.perform(put("/api/v1/staff-accounts/" + employeeId).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(update))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", token)).andExpect(status().isOk()).andExpect(jsonPath("$.roles[0]").value("ROLE_BRANCH_MANAGER")).andExpect(jsonPath("$.branchIds").isEmpty());
        mvc.perform(get("/api/v1/resources").header("Authorization", token).header("X-Branch-Id", branch.toString()).param("branchId", branch.toString())).andExpect(status().isForbidden());
        var reset = json.writeValueAsString(java.util.Map.of("password", "password-two"));
        mvc.perform(put("/api/v1/staff-accounts/" + employeeId + "/password").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(reset)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", token)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(initial)).andExpect(status().isBadRequest());
        var next = json.writeValueAsString(java.util.Map.of("username", employee, "password", "password-two"));
        String newToken = "Bearer " + json.readTree(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(next)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asString();
        var wrong = json.writeValueAsString(java.util.Map.of("currentPassword", "incorrect", "newPassword", "password-three"));
        mvc.perform(put("/api/v1/auth/password").header("Authorization", newToken).contentType(MediaType.APPLICATION_JSON).content(wrong)).andExpect(status().isBadRequest());
        var change = json.writeValueAsString(java.util.Map.of("currentPassword", "password-two", "newPassword", "password-three"));
        mvc.perform(put("/api/v1/auth/password").header("Authorization", newToken).contentType(MediaType.APPLICATION_JSON).content(change)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", newToken)).andExpect(status().isUnauthorized());
        var last = json.writeValueAsString(java.util.Map.of("username", employee, "password", "password-three"));
        String latest = "Bearer " + json.readTree(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(last)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asString();
        var inactive = java.util.Map.of("role", "ROLE_CASHIER", "status", "INACTIVE", "branchIds", java.util.List.of());
        mvc.perform(put("/api/v1/staff-accounts/" + employeeId).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(inactive))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", latest)).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/v1/staff-accounts/" + employeeId).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(update))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", latest)).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/v1/staff-accounts/" + user).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(inactive))).andExpect(status().isNotFound());
    }

    @Test
    void employeeProfilesAreScopedAndHaveNoLogin() throws Exception {
        UUID tenant = db.queryForObject("select tenant_id from users where id=?", UUID.class, user);
        UUID branch = UUID.randomUUID(), outside = UUID.randomUUID();
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, branch.toString(), "A");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", outside, tenant, outside.toString(), "B");
        db.update("insert into user_branches(user_id,branch_id) values (?,?)", user, branch);
        db.update("update user_roles set role='ROLE_BRANCH_MANAGER' where user_id=?", user);
        String auth = "Bearer " + json.readTree(login("test-password", 200)).get("accessToken").asString();
        String body = json.writeValueAsString(java.util.Map.of("branchId", branch, "fullName", "Test profile", "jobTitle", "Phục vụ", "active", true));
        String result = mvc.perform(post("/api/v1/employee-profiles").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String id = json.readTree(result).get("id").asString();
        mvc.perform(get("/api/v1/employee-profiles").header("Authorization", auth).param("branchId", branch.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/v1/employee-profiles").header("Authorization", auth).param("branchId", outside.toString())).andExpect(status().isNotFound());
        mvc.perform(put("/api/v1/employee-profiles/" + id).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(body.replace(branch.toString(), outside.toString()))).andExpect(status().isNotFound());
        assertEquals(0, db.queryForObject("select count(*) from users where full_name='Test profile' and tenant_id=?", Integer.class, tenant));
        String cashier = json.writeValueAsString(java.util.Map.of("username", "profile-" + UUID.randomUUID(), "password", "password123"));
        mvc.perform(post("/api/v1/employee-profiles/" + id + "/account").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(cashier)).andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/employee-profiles/" + id).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(body.replace("Phục vụ", "Quản lý chi nhánh"))).andExpect(status().isNotFound());
        mvc.perform(put("/api/v1/employee-profiles/" + id).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(body.replace("Phục vụ", "Thu ngân"))).andExpect(status().isOk());
        String account = mvc.perform(post("/api/v1/employee-profiles/" + id + "/account").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(cashier)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertEquals("Test profile", json.readTree(account).get("fullName").asString());
        mvc.perform(post("/api/v1/employee-profiles/" + id + "/account").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(cashier)).andExpect(status().isBadRequest());
        assertNotNull(db.queryForObject("select user_id from employee_profiles where id=?", UUID.class, UUID.fromString(id)));
    }

    @Test
    void employeeProfileAndAccountSupportMultipleBranches() throws Exception {
        UUID tenant = db.queryForObject("select tenant_id from users where id=?", UUID.class, user);
        UUID first = UUID.randomUUID(), second = UUID.randomUUID();
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", first, tenant, first.toString(), "First");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", second, tenant, second.toString(), "Second");
        db.update("update user_roles set role='ROLE_BUSINESS_OWNER' where user_id=?", user);
        String auth = "Bearer " + json.readTree(login("test-password", 200)).get("accessToken").asString();
        var data = java.util.Map.of("branchIds", java.util.List.of(first, second), "fullName", "Cashier", "jobTitle", "Thu ngân", "active", true);
        String profile = mvc.perform(post("/api/v1/employee-profiles").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(data))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String profileId = json.readTree(profile).get("id").asString();
        mvc.perform(get("/api/v1/employee-profiles").header("Authorization", auth).param("branchId", second.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        String username = "cashier-" + UUID.randomUUID();
        String account = json.writeValueAsString(java.util.Map.of("username", username, "password", "password123"));
        String accountResult = mvc.perform(post("/api/v1/employee-profiles/" + profileId + "/account").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(account)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String accountId = json.readTree(accountResult).get("id").asString();
        String cashier = "Bearer " + json.readTree(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(java.util.Map.of("username", username, "password", "password123")))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("accessToken").asString();
        mvc.perform(get("/api/v1/auth/me").header("Authorization", cashier)).andExpect(status().isOk()).andExpect(jsonPath("$.branchIds.length()").value(2));
        mvc.perform(get("/api/v1/branches/mine").header("Authorization", cashier)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        var changed = java.util.Map.of("branchIds", java.util.List.of(first), "fullName", "Cashier", "jobTitle", "Thu ngân", "active", true);
        var directUpdate = java.util.Map.of("branchIds", java.util.List.of(first), "role", "ROLE_CASHIER", "status", "ACTIVE");
        mvc.perform(put("/api/v1/staff-accounts/" + accountId).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(directUpdate))).andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/employee-profiles/" + profileId).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(changed))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", cashier)).andExpect(status().isOk()).andExpect(jsonPath("$.branchIds.length()").value(1));
        mvc.perform(get("/api/v1/branches/mine").header("Authorization", cashier)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(first.toString()));
    }

    @Test
    void foreignTenantBranchMembershipDoesNotGrantAccess() throws Exception {
        UUID foreignTenant = UUID.randomUUID();
        UUID foreignBranch = UUID.randomUUID();
        db.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE')", foreignTenant, foreignTenant.toString(), "F03 other tenant");
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", foreignBranch, foreignTenant, foreignBranch.toString(), "F03 other branch");
        db.update("INSERT INTO user_branches(user_id,branch_id) VALUES (?,?)", user, foreignBranch);
        var response = json.readTree(login("test-password", 200));
        assertTrue(response.get("branchIds").isEmpty());
        String rawToken = response.get("accessToken").asString();
        assertTrue(tokens.extractAllClaims(rawToken).get("branch_ids", java.util.List.class).isEmpty());
        String token = "Bearer " + rawToken;
        mvc.perform(get("/api/v1/auth/me").header("Authorization", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.branchIds").isEmpty());
        mvc.perform(get("/api/v1/resources").param("branchId", foreignBranch.toString()).header("Authorization", token))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/branches/" + foreignBranch).header("Authorization", token))
                .andExpect(status().isForbidden());
    }

    @Test
    void disabledBranchIsRemovedFromCurrentAndNewSessions() throws Exception {
        UUID tenant = db.queryForObject("SELECT tenant_id FROM users WHERE id = ?", UUID.class, user);
        UUID branch = UUID.randomUUID();
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", branch, tenant, branch.toString(), "F03 inactive branch");
        db.update("INSERT INTO user_branches(user_id,branch_id) VALUES (?,?)", user, branch);
        String oldToken = "Bearer " + json.readTree(login("test-password", 200)).get("accessToken").asString();
        db.update("UPDATE branches SET is_active = FALSE WHERE id = ?", branch);
        mvc.perform(get("/api/v1/resources").param("branchId", branch.toString()).header("Authorization", oldToken).header("X-Branch-Id", branch.toString()))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", oldToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.branchIds").isEmpty());
        mvc.perform(get("/api/v1/resources").param("branchId", branch.toString()).header("Authorization", oldToken))
                .andExpect(status().isNotFound());
        var response = json.readTree(login("test-password", 200));
        assertTrue(response.get("branchIds").isEmpty());
        assertTrue(tokens.extractAllClaims(response.get("accessToken").asString()).get("branch_ids", java.util.List.class).isEmpty());
    }
}
