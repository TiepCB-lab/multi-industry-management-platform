package com.multiindustry.platform.modules.identity;

import static org.junit.jupiter.api.Assertions.*;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class SystemTenantPostgresTest {
    @Autowired JdbcTemplate db;
    @Autowired com.multiindustry.platform.modules.tenant.service.TenantService tenants;
    @Autowired com.multiindustry.platform.modules.identity.service.AdminBootstrapService bootstrap;
    @Autowired MockMvc mvc;
    @Autowired com.multiindustry.platform.modules.identity.repository.UserRepository users;
    @Autowired com.multiindustry.platform.common.security.JwtTokenProvider tokens;
    @Autowired org.springframework.security.crypto.password.PasswordEncoder passwords;
    @Autowired jakarta.persistence.EntityManager entityManager;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactionManager;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        properties.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        properties.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
    }

    @Test
    void adminIsMovedToSeparateSystemTenantWithoutLosingBusinessRecords() {
        assertEquals(1, db.queryForObject("SELECT count(*) FROM tenants WHERE is_system", Integer.class));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM users u JOIN user_roles r ON r.user_id=u.id JOIN tenants t ON t.id=u.tenant_id WHERE r.role='ROLE_SYSTEM_ADMIN' AND NOT t.is_system", Integer.class));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM branches b JOIN tenants t ON t.id=b.tenant_id WHERE t.is_system", Integer.class));
        assertTrue(db.queryForObject("SELECT count(*) FROM tenants WHERE NOT is_system", Integer.class) > 0);
        UUID demoAdmin = UUID.fromString("a0000000-0000-0000-0000-000000000001");
        assertEquals(1, db.queryForObject("SELECT count(*) FROM users WHERE id=? AND auth_version>0", Integer.class, demoAdmin));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void systemTenantCannotBeSuspended() {
        UUID system = db.queryForObject("SELECT id FROM tenants WHERE is_system", UUID.class);
        assertThrows(com.multiindustry.platform.common.exception.BusinessRuleException.class,
                () -> tenants.updateStatus(system, com.multiindustry.platform.modules.tenant.domain.TenantStatus.SUSPENDED));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void tenantWithOpenOrderCannotBeSuspended() {
        UUID tenant = UUID.randomUUID();
        UUID branch = UUID.randomUUID();
        db.update("INSERT INTO tenants(id,code,name,industry_type,status,is_system) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE',false)", tenant, "test-" + tenant, "Test tenant");
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", branch, tenant, "B1", "Test branch");
        db.update("INSERT INTO orders(tenant_id,branch_id,order_number,status) VALUES (?,?,?,'OPEN')", tenant, branch, "test-" + UUID.randomUUID());
        assertThrows(com.multiindustry.platform.common.exception.IllegalStateTransitionException.class,
                () -> tenants.updateStatus(tenant, com.multiindustry.platform.modules.tenant.domain.TenantStatus.SUSPENDED));
        assertEquals("ACTIVE", db.queryForObject("SELECT status FROM tenants WHERE id=?", String.class, tenant));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void closedTenantCannotBeReactivatedThroughStatusApi() {
        UUID tenant = UUID.randomUUID();
        db.update("INSERT INTO tenants(id,code,name,industry_type,status,is_system) VALUES (?,?,?,'FNB_RESTAURANT','CLOSED',false)", tenant, "test-" + tenant, "Test tenant");
        assertThrows(com.multiindustry.platform.common.exception.IllegalStateTransitionException.class,
                () -> tenants.updateStatus(tenant, com.multiindustry.platform.modules.tenant.domain.TenantStatus.ACTIVE));
    }

    @Test
    void suspensionWaitsForConcurrentOrderCreation() throws Exception {
        assertTrue(db.queryForObject("SELECT current_database()", String.class).endsWith("_test"));
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID();
        db.update("INSERT INTO tenants(id,code,name,industry_type,status,is_system) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE',false)", tenant, "test-" + tenant, "Test tenant");
        db.update("INSERT INTO branches(id,tenant_id,code,name) VALUES (?,?,?,?)", branch, tenant, "B1", "Test branch");
        var locked = new java.util.concurrent.CountDownLatch(1);
        var release = new java.util.concurrent.CountDownLatch(1);
        var attemptingSuspend = new java.util.concurrent.CountDownLatch(1);
        var tx = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var create = pool.submit(() -> tx.executeWithoutResult(status -> {
                tenants.lockActive(tenant);
                locked.countDown();
                try {
                    if (!release.await(10, java.util.concurrent.TimeUnit.SECONDS)) throw new IllegalStateException("Test timed out");
                } catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
                db.update("INSERT INTO orders(tenant_id,branch_id,order_number,status) VALUES (?,?,?,'OPEN')", tenant, branch, "test-" + UUID.randomUUID());
            }));
            assertTrue(locked.await(10, java.util.concurrent.TimeUnit.SECONDS));
            var suspend = pool.submit(() -> { attemptingSuspend.countDown(); return tenants.updateStatus(tenant, com.multiindustry.platform.modules.tenant.domain.TenantStatus.SUSPENDED); });
            assertTrue(attemptingSuspend.await(10, java.util.concurrent.TimeUnit.SECONDS));
            assertThrows(java.util.concurrent.TimeoutException.class, () -> suspend.get(300, java.util.concurrent.TimeUnit.MILLISECONDS));
            release.countDown();
            create.get(10, java.util.concurrent.TimeUnit.SECONDS);
            var error = assertThrows(java.util.concurrent.ExecutionException.class, () -> suspend.get(10, java.util.concurrent.TimeUnit.SECONDS));
            assertInstanceOf(com.multiindustry.platform.common.exception.IllegalStateTransitionException.class, error.getCause());
            assertEquals("ACTIVE", db.queryForObject("SELECT status FROM tenants WHERE id=?", String.class, tenant));
        } finally {
            release.countDown();
            db.update("DELETE FROM orders WHERE tenant_id=?", tenant);
            db.update("DELETE FROM branches WHERE tenant_id=?", tenant);
            db.update("DELETE FROM tenants WHERE id=?", tenant);
        }
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void bootstrapDoesNotOverwriteExistingAdminAndCanCreateWhenNoneIsActive() {
        String name = "bootstrap-" + UUID.randomUUID();
        assertFalse(bootstrap.createFirstAdmin(name, "Bootstrap test", "bootstrap-test-password"));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM users WHERE username=?", Integer.class, name));
        db.update("UPDATE users SET status='INACTIVE' WHERE id IN (SELECT user_id FROM user_roles WHERE role='ROLE_SYSTEM_ADMIN')");
        assertTrue(bootstrap.createFirstAdmin(name, "Bootstrap test", "bootstrap-test-password"));
        assertFalse(bootstrap.createFirstAdmin(name, "Changed", "another-test-password"));
        assertEquals(1, db.queryForObject("SELECT count(*) FROM users u JOIN tenants t ON t.id=u.tenant_id JOIN user_roles r ON r.user_id=u.id WHERE u.username=? AND t.is_system AND r.role='ROLE_SYSTEM_ADMIN'", Integer.class, name));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void adminContextRequiresAdminAndAdminCannotUseBusinessApi() throws Exception {
        UUID adminId = db.queryForObject("SELECT user_id FROM user_roles WHERE role='ROLE_SYSTEM_ADMIN' LIMIT 1", UUID.class);
        db.update("UPDATE users SET status='ACTIVE' WHERE id=?", adminId);
        var admin = users.findById(adminId).orElseThrow();
        String token = tokens.generateToken(admin, java.util.List.of());
        mvc.perform(get("/api/v1/admin/context").header("Authorization", "Bearer " + token)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/catalog/items").header("Authorization", "Bearer " + token)).andExpect(status().is4xxClientError());
        mvc.perform(get("/api/v1/admin/context")).andExpect(status().isUnauthorized());
        UUID businessTenant = db.queryForObject("SELECT id FROM tenants WHERE NOT is_system LIMIT 1", UUID.class);
        for (String role : java.util.List.of("ROLE_BUSINESS_OWNER", "ROLE_BRANCH_MANAGER", "ROLE_CASHIER")) {
            UUID id = UUID.randomUUID();
            db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')", id, businessTenant, "test-" + id, "unused", "Test user");
            db.update("INSERT INTO user_roles(user_id,role) VALUES (?,?)", id, role);
            String businessToken = tokens.generateToken(users.findById(id).orElseThrow(), java.util.List.of());
            mvc.perform(get("/api/v1/admin/context").header("Authorization", "Bearer " + businessToken)).andExpect(status().isForbidden());
        }
    }

    @Test
    void concurrentBootstrapCreatesAtMostOneAdmin() throws Exception {
        String database = db.queryForObject("SELECT current_database()", String.class);
        assertNotNull(database);
        assertTrue(database.endsWith("_test"), "Bootstrap concurrency test requires a dedicated test database");
        UUID seeded = UUID.fromString("a0000000-0000-0000-0000-000000000001");
        String prefix = "bootstrap-race-" + UUID.randomUUID();
        db.update("UPDATE users SET status='INACTIVE' WHERE id=?", seeded);
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var start = new java.util.concurrent.CountDownLatch(1);
            var one = pool.submit(() -> { start.await(); return bootstrap.createFirstAdmin(prefix + "a", "Admin A", "bootstrap-test-password"); });
            var two = pool.submit(() -> { start.await(); return bootstrap.createFirstAdmin(prefix + "b", "Admin B", "bootstrap-test-password"); });
            start.countDown();
            assertNotEquals(one.get(20, java.util.concurrent.TimeUnit.SECONDS), two.get(20, java.util.concurrent.TimeUnit.SECONDS));
            assertEquals(1, db.queryForObject("SELECT count(*) FROM users WHERE username LIKE ?", Integer.class, prefix + "%"));
        } finally {
            db.update("DELETE FROM users WHERE username LIKE ?", prefix + "%");
            db.update("UPDATE users SET status='ACTIVE' WHERE id=?", seeded);
        }
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void businessAccountInSystemTenantCannotAuthenticateRequests() throws Exception {
        UUID system = db.queryForObject("SELECT id FROM tenants WHERE is_system", UUID.class);
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')", id, system, "misconfigured-" + id, "unused", "Misconfigured");
        db.update("INSERT INTO user_roles(user_id,role) VALUES (?,'ROLE_BUSINESS_OWNER')", id);
        String token = tokens.generateToken(users.findById(id).orElseThrow(), java.util.List.of());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token)).andExpect(status().isUnauthorized());
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void suspendedTenantRejectsLoginAndExistingToken() throws Exception {
        UUID tenant = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        String username = "suspended-" + userId;
        db.update("INSERT INTO tenants(id,code,name,industry_type,status,is_system) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE',false)", tenant, "test-" + tenant, "Test tenant");
        db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')", userId, tenant, username, passwords.encode("temporary-test-password"), "Test owner");
        db.update("INSERT INTO user_roles(user_id,role) VALUES (?,'ROLE_BUSINESS_OWNER')", userId);
        String token = tokens.generateToken(users.findById(userId).orElseThrow(), java.util.List.of());
        db.update("UPDATE tenants SET status='SUSPENDED' WHERE id=?", tenant);
        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token)).andExpect(status().isUnauthorized());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/auth/login")
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content("{\"username\":\"" + username + "\",\"password\":\"temporary-test-password\"}"))
                .andExpect(status().is4xxClientError());
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void reactivatedTenantDoesNotRestoreOldTokens() throws Exception {
        UUID tenant = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        db.update("INSERT INTO tenants(id,code,name,industry_type,status,is_system) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE',false)", tenant, "test-" + tenant, "Test tenant");
        db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')", userId, tenant, "reactivated-" + userId, "unused", "Test owner");
        db.update("INSERT INTO user_roles(user_id,role) VALUES (?,'ROLE_BUSINESS_OWNER')", userId);
        String token = tokens.generateToken(users.findById(userId).orElseThrow(), java.util.List.of());
        tenants.updateStatus(tenant, com.multiindustry.platform.modules.tenant.domain.TenantStatus.SUSPENDED);
        tenants.updateStatus(tenant, com.multiindustry.platform.modules.tenant.domain.TenantStatus.ACTIVE);
        entityManager.flush();
        entityManager.clear();
        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token)).andExpect(status().isUnauthorized());
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void productionGuardRejectsDemoWithLowercaseActiveStatus() {
        db.update("UPDATE users SET status='inactive' WHERE id='a0000000-0000-0000-0000-000000000002'");
        db.update("UPDATE users SET status='active' WHERE id='a0000000-0000-0000-0000-000000000001'");
        var guard = new com.multiindustry.platform.common.security.ProductionSecurityGuard(db, "a-unique-test-secret-that-is-longer-than-32-bytes");
        assertThrows(IllegalStateException.class, guard::afterPropertiesSet);
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void productionGuardRejectsReportingDemoAccounts() {
        db.update("UPDATE users SET status='INACTIVE' WHERE id IN ('a0000000-0000-0000-0000-000000000001'::uuid,'a0000000-0000-0000-0000-000000000002'::uuid)");
        UUID businessTenant = db.queryForObject("SELECT id FROM tenants WHERE NOT is_system LIMIT 1", UUID.class);
        db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')",
                UUID.fromString("33333333-0001-000a-0001-000000000001"), businessTenant,
                "reporting-demo-test", "unused", "Reporting demo");
        var guard = new com.multiindustry.platform.common.security.ProductionSecurityGuard(db, "a-unique-test-secret-that-is-longer-than-32-bytes");
        assertThrows(IllegalStateException.class, guard::afterPropertiesSet);
    }

    @Test
    void preMigrationAdminTokenIsRejected() throws Exception {
        UUID id = UUID.fromString("a0000000-0000-0000-0000-000000000001");
        var migrated = users.findById(id).orElseThrow();
        UUID oldTenant = db.queryForObject("SELECT b.tenant_id FROM user_branches ub JOIN branches b ON b.id=ub.branch_id WHERE ub.user_id=? LIMIT 1", UUID.class, id);
        var old = com.multiindustry.platform.modules.identity.domain.User.builder().tenantId(oldTenant).username(migrated.getUsername())
                .fullName(migrated.getFullName()).status("ACTIVE").roles(java.util.Set.of("ROLE_SYSTEM_ADMIN"))
                .authVersion(migrated.getAuthVersion() - 1).build();
        old.setId(id);
        String token = tokens.generateToken(old, java.util.List.of());
        mvc.perform(get("/api/v1/auth/me").header("Authorization", "Bearer " + token)).andExpect(status().isUnauthorized());
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void legacyUnprefixedAdminRoleWorksInSystemTenant() throws Exception {
        UUID system = db.queryForObject("SELECT id FROM tenants WHERE is_system", UUID.class);
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')", id, system, "legacy-" + id, "unused", "Legacy Admin");
        db.update("INSERT INTO user_roles(user_id,role) VALUES (?,'SYSTEM_ADMIN')", id);
        String token = tokens.generateToken(users.findById(id).orElseThrow(), java.util.List.of());
        mvc.perform(get("/api/v1/admin/context").header("Authorization", "Bearer " + token)).andExpect(status().isOk());
    }
}
