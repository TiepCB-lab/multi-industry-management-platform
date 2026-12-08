package com.multiindustry.platform.modules.analytics;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Set;
import java.util.UUID;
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
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class ManagementDashboardPostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JwtTokenProvider tokens;
    @Autowired JdbcTemplate db;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry props) {
        props.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        props.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        props.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
        props.add("spring.flyway.locations", () -> System.getenv().getOrDefault("MIMP_TEST_FLYWAY_LOCATIONS", "classpath:db/migration"));
    }

    @Test
    void dailyRevenueRequiresRoleAndScopesTenantBranchAndDate() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), otherBranch = UUID.randomUUID();
        UUID otherTenant = UUID.randomUUID();
        db.update("insert into analytics.dim_date(date_key,full_date,day_of_week,day_name,month,quarter,year,is_weekend) values (20261115,'2026-11-15',7,'Sunday',11,4,2026,true) on conflict (date_key) do nothing");
        db.update("insert into analytics.fact_daily_revenue(date_key,tenant_id,branch_id,total_revenue,product_revenue) values (20261115,?,?,100,100)", tenant, branch);
        db.update("insert into analytics.fact_daily_revenue(date_key,tenant_id,branch_id,total_revenue) values (20261115,?,?,999)", tenant, otherBranch);
        db.update("insert into analytics.fact_daily_revenue(date_key,tenant_id,branch_id,total_revenue) values (20261115,?,?,777)", otherTenant, branch);
        String owner = token(tenant, branch, "ROLE_BUSINESS_OWNER");
        String manager = token(tenant, branch, "ROLE_BRANCH_MANAGER");
        String staff = token(tenant, branch, "ROLE_STAFF");
        String url = "/api/v1/analytics/revenue/daily";
        mvc.perform(get(url).param("branchId", branch.toString()).param("startDate", "2026-11-15").param("endDate", "2026-11-15").header("Authorization", owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].date").value("2026-11-15")).andExpect(jsonPath("$[0].totalRevenue").value(100));
        mvc.perform(get(url).param("branchId", branch.toString()).param("startDate", "2026-11-15").param("endDate", "2026-11-15").header("Authorization", manager)).andExpect(status().isOk());
        mvc.perform(get(url).param("branchId", branch.toString()).param("startDate", "2026-11-15").param("endDate", "2026-11-15").header("Authorization", staff)).andExpect(status().isForbidden());
        mvc.perform(get(url).param("branchId", otherBranch.toString()).param("startDate", "2026-11-15").param("endDate", "2026-11-15").header("Authorization", owner)).andExpect(status().isNotFound());
        mvc.perform(get(url).param("branchId", branch.toString()).param("startDate", "2026-11-16").param("endDate", "2026-11-15").header("Authorization", owner)).andExpect(status().isBadRequest());
        mvc.perform(get(url).param("branchId", branch.toString()).param("startDate", "2026-11-15").param("endDate", "2026-11-15")).andExpect(status().isUnauthorized());
    }

    @Test
    @Transactional
    void dashboardMatchesMartForControlledFixture() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), order = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,'FNB','ACTIVE')", tenant, tenant.toString(), "Test");
        db.update("insert into branches(id,tenant_id,code,name) values (?,?,?,'Test')", branch, tenant, branch.toString());
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,subtotal,total_amount,created_at) values (?,?,?,?,'COMPLETED',125,125,current_timestamp - interval '1 day')", order, tenant, branch, order.toString());
        db.update("insert into payment_records(tenant_id,order_id,idempotency_key,payment_method,amount_paid,payment_status,recorded_at) values (?,?,?,'CASH',125,'SUCCESS',current_timestamp)", tenant, order, order.toString());

        db.update("""
                insert into analytics.dim_date(date_key,full_date,day_of_week,day_name,month,quarter,year,is_weekend)
                select to_char(d,'YYYYMMDD')::int, d, extract(isodow from d)::int,
                       trim(to_char(d,'Day')), extract(month from d)::int, extract(quarter from d)::int,
                       extract(year from d)::int, extract(isodow from d)>=6
                from (select (current_timestamp at time zone 'Asia/Ho_Chi_Minh')::date as d) dates
                on conflict (date_key) do nothing
                """);
        db.update("""
                insert into analytics.fact_daily_revenue(tenant_id,branch_id,date_key,total_revenue,completed_orders_count)
                values (?,?,to_char(current_timestamp at time zone 'Asia/Ho_Chi_Minh','YYYYMMDD')::int,125,1)
                """, tenant, branch);

        var fact = db.queryForMap("""
                select f.total_revenue, f.completed_orders_count
                from analytics.fact_daily_revenue f join analytics.dim_date d on d.date_key=f.date_key
                where f.tenant_id=? and f.branch_id=? and d.full_date=(current_timestamp at time zone 'Asia/Ho_Chi_Minh')::date
                """, tenant, branch);
        org.junit.jupiter.api.Assertions.assertEquals(0, ((java.math.BigDecimal) fact.get("total_revenue")).compareTo(new java.math.BigDecimal("125")));
        org.junit.jupiter.api.Assertions.assertEquals(1, ((Number) fact.get("completed_orders_count")).intValue());
        mvc.perform(get("/api/v1/analytics/dashboard").param("branchId", branch.toString()).header("Authorization", token(tenant, branch, "ROLE_BUSINESS_OWNER")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revenue").value(125)).andExpect(jsonPath("$.completed").value(1));
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "MIMP_DASHBOARD_ETL_CONTAINER", matches = "mimp-dashboard-test-[a-z0-9]+")
    void dashboardMatchesMartAfterRealBatch() throws Exception {
        org.junit.jupiter.api.Assertions.assertEquals("mimp_test", db.queryForObject("select current_database()", String.class),
                "This test must use a dedicated mimp_test database");
        String databaseUrl = System.getenv("MIMP_DASHBOARD_ETL_DATABASE_URL");
        org.junit.jupiter.api.Assertions.assertNotNull(databaseUrl, "MIMP_DASHBOARD_ETL_DATABASE_URL is required");
        var databaseUri = java.net.URI.create(databaseUrl);
        org.junit.jupiter.api.Assertions.assertTrue("postgresql".equals(databaseUri.getScheme())
                && "127.0.0.1".equals(databaseUri.getHost()) && "/mimp_test".equals(databaseUri.getPath()),
                "ETL must use the isolated PostgreSQL container's mimp_test database");
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), order = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,'FNB','ACTIVE')", tenant, tenant.toString(), "Batch test");
        db.update("insert into branches(id,tenant_id,code,name) values (?,?,?,'Batch test')", branch, tenant, branch.toString());
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,subtotal,total_amount) values (?,?,?,?,'COMPLETED',125,125)", order, tenant, branch, order.toString());
        db.update("insert into payment_records(tenant_id,order_id,idempotency_key,payment_method,amount_paid,payment_status) values (?,?,?,'CASH',125,'SUCCESS')", tenant, order, order.toString());

        ProcessBuilder command = new ProcessBuilder("docker", "run", "--rm", "--network",
                "container:" + System.getenv("MIMP_DASHBOARD_ETL_CONTAINER"), "-e", "DATABASE_URL",
                "mimp-dashboard-etl-test");
        command.environment().put("DATABASE_URL", databaseUrl);
        command.redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.DISCARD);
        Process batch = command.start();
        if (!batch.waitFor(Duration.ofMinutes(2).toSeconds(), java.util.concurrent.TimeUnit.SECONDS)) {
            batch.destroyForcibly();
            org.junit.jupiter.api.Assertions.fail("ETL batch timed out");
        }
        org.junit.jupiter.api.Assertions.assertEquals(0, batch.exitValue(), "Real ETL batch failed; inspect batch logs");
        var fact = db.queryForMap("""
                select f.total_revenue, f.completed_orders_count
                from analytics.fact_daily_revenue f join analytics.dim_date d on d.date_key=f.date_key
                where f.tenant_id=? and f.branch_id=? and d.full_date=(current_timestamp at time zone 'Asia/Ho_Chi_Minh')::date
                """, tenant, branch);
        org.junit.jupiter.api.Assertions.assertEquals(0, ((java.math.BigDecimal) fact.get("total_revenue")).compareTo(new java.math.BigDecimal("125")));
        org.junit.jupiter.api.Assertions.assertEquals(1, ((Number) fact.get("completed_orders_count")).intValue());
        mvc.perform(get("/api/v1/analytics/dashboard").param("branchId", branch.toString()).header("Authorization", token(tenant, branch, "ROLE_BUSINESS_OWNER")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revenue").value(125)).andExpect(jsonPath("$.completed").value(1));
    }

    @Test
    @Transactional
    void dashboardRejectsTamperedTokensAndDoesNotTrustBranchHeaders() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), otherTenant = UUID.randomUUID(), otherBranch = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,'FNB','ACTIVE'), (?,?,?,'FNB','ACTIVE')",
                tenant, tenant.toString(), "One", otherTenant, otherTenant.toString(), "Two");
        db.update("insert into branches(id,tenant_id,code,name) values (?,?,?,'One'), (?,?,?,'Two')",
                branch, tenant, branch.toString(), otherBranch, otherTenant, otherBranch.toString());
        UUID order = UUID.randomUUID(), otherOrder = UUID.randomUUID();
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,total_amount) values (?,?,?,?,'COMPLETED',100), (?,?,?,?,'COMPLETED',999)",
                order, tenant, branch, order.toString(), otherOrder, otherTenant, otherBranch, otherOrder.toString());
        db.update("insert into payment_records(tenant_id,order_id,idempotency_key,payment_method,amount_paid,payment_status) values (?,?,?,'CASH',100,'SUCCESS'), (?,?,?,'CASH',999,'SUCCESS')",
                tenant, order, order.toString(), otherTenant, otherOrder, otherOrder.toString());

        String owner = token(tenant, branch, "ROLE_BUSINESS_OWNER");
        String dashboard = "/api/v1/analytics/dashboard";
        mvc.perform(get(dashboard).param("branchId", branch.toString()).header("Authorization", owner)
                .header("X-Branch-Id", otherBranch.toString()).header("X-Tenant-Id", otherTenant.toString()))
                .andExpect(status().isForbidden());
        mvc.perform(get(dashboard).param("branchId", otherBranch.toString()).header("Authorization", owner)
                .header("X-Branch-Id", otherBranch.toString()))
                .andExpect(status().isForbidden());
        mvc.perform(get(dashboard).param("branchId", branch.toString()).header("Authorization", owner)
                .header("X-Branch-Id", branch.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revenue").value(100));
        int signature = owner.lastIndexOf('.') + 1;
        String tampered = owner.substring(0, signature) + (owner.charAt(signature) == 'A' ? 'B' : 'A') + owner.substring(signature + 1);
        mvc.perform(get(dashboard).param("branchId", branch.toString()).header("Authorization", tampered))
                .andExpect(status().isUnauthorized());
        String[] parts = owner.substring("Bearer ".length()).split("\\.");
        String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        String forgedClaims = claims.replace(tenant.toString(), otherTenant.toString());
        org.junit.jupiter.api.Assertions.assertNotEquals(claims, forgedClaims);
        String forgedPayload = Base64.getUrlEncoder().withoutPadding().encodeToString(forgedClaims.getBytes(StandardCharsets.UTF_8));
        String forged = "Bearer " + parts[0] + "." + forgedPayload + "." + parts[2];
        mvc.perform(get(dashboard).param("branchId", otherBranch.toString()).header("Authorization", forged))
                .andExpect(status().isUnauthorized());
        mvc.perform(get(dashboard).param("branchId", branch.toString()).header("Authorization", "Bearer invalid"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get(dashboard).param("branchId", branch.toString()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void realBranchKpisAndRoleRestrictions() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), other = UUID.randomUUID(), order = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "T" + tenant, "Test", "FNB", "ACTIVE");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, "B1", "One");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", other, tenant, "B2", "Two");
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version) values (?,?,?,?,?,'TABLE_FNB',4,'OCCUPIED',0)", UUID.randomUUID(), tenant, branch, "T1", "Table");
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,total_amount,version) values (?,?,?,?,?,?,0)", order, tenant, branch, "O1", "COMPLETED", 45000);
        db.update("insert into payment_records(id,tenant_id,order_id,idempotency_key,payment_method,amount_paid,payment_status,transaction_reference,recorded_at) values (?,?,?,?,?,?, 'SUCCESS',?, current_timestamp)", UUID.randomUUID(), tenant, order, "key1", "CASH", 45000, "tx1");
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,total_amount,version) values (?,?,?,?,?,?,0)", UUID.randomUUID(), tenant, branch, "O2", "PENDING_PAYMENT", 10000);
        String owner = token(tenant, branch, "ROLE_BUSINESS_OWNER"), manager = token(tenant, branch, "ROLE_BRANCH_MANAGER"), staff = token(tenant, branch, "ROLE_STAFF");
        mvc.perform(get("/api/v1/analytics/dashboard").param("branchId", branch.toString()).header("Authorization", owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revenue").value(45000)).andExpect(jsonPath("$.completed").value(1))
                .andExpect(jsonPath("$.occupied").value(1)).andExpect(jsonPath("$.resources").value(1)).andExpect(jsonPath("$.pending").value(1))
                .andExpect(jsonPath("$.fetchedAt").isNotEmpty());
        mvc.perform(get("/api/v1/analytics/dashboard").param("branchId", branch.toString()).header("Authorization", manager)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/analytics/dashboard").param("branchId", branch.toString()).header("Authorization", staff)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/analytics/dashboard").param("branchId", other.toString()).header("Authorization", owner)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/configurations/pricing-policies").header("Authorization", manager)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/configurations/pricing-policies").header("Authorization", staff)).andExpect(status().isForbidden());
        String draft = "{\"version\":\"v1.0\",\"schemaData\":{\"enabledModules\":{\"moduleSessions\":false},\"resourceTypes\":[{\"code\":\"TABLE_FNB\",\"supportsSession\":false}],\"fsmRules\":[]}}";
        mvc.perform(post("/api/v1/configurations/drafts").header("Authorization", manager).contentType(MediaType.APPLICATION_JSON).content(draft)).andExpect(status().isForbidden());
        String first = mvc.perform(post("/api/v1/configurations/drafts").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(draft))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("DRAFT")).andReturn().getResponse().getContentAsString();
        String second = mvc.perform(post("/api/v1/configurations/drafts").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(draft.replace("v1.0", "v2.0")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var json = JsonMapper.builder().build();
        String firstId = json.readTree(first).get("id").asString(), secondId = json.readTree(second).get("id").asString();
        mvc.perform(post("/api/v1/configurations/" + firstId + "/activate").header("Authorization", owner)
                .header("X-Expected-Configuration", "none")).andExpect(status().isOk());
        mvc.perform(post("/api/v1/configurations/" + secondId + "/activate").header("Authorization", owner)
                .header("X-Expected-Configuration", "none")).andExpect(status().isConflict());
        mvc.perform(get("/api/v1/configurations/active").header("Authorization", owner)).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(firstId));
    }

    @Test
    @Transactional
    void dashboardBreaksDownTodayRevenueByPaymentMethod() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), otherBranch = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,'FNB_RESTAURANT','ACTIVE')", tenant, "T-" + tenant, "Test");
        db.update("insert into branches(id,tenant_id,code,name) values (?,?,?,'B1'), (?,?,?,'B2')", branch, tenant, "B1-" + branch, otherBranch, tenant, "B2-" + otherBranch);
        insertPayment(tenant, branch, "CASH", 100000, "SUCCESS", "current_timestamp");
        insertPayment(tenant, branch, "TRANSFER", 250000, "SUCCESS", "current_timestamp");
        insertPayment(tenant, branch, "CARD", 150000, "SUCCESS", "current_timestamp");
        insertPayment(tenant, branch, "CASH", 999999, "FAILED", "current_timestamp");
        insertPayment(tenant, otherBranch, "CASH", 888888, "SUCCESS", "current_timestamp");

        mvc.perform(get("/api/v1/analytics/dashboard").param("branchId", branch.toString()).header("Authorization", token(tenant, branch, "ROLE_BUSINESS_OWNER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revenue").value(500000))
                .andExpect(jsonPath("$.completed").value(3))
                .andExpect(jsonPath("$.cashRevenue").value(100000))
                .andExpect(jsonPath("$.cashCount").value(1))
                .andExpect(jsonPath("$.transferRevenue").value(250000))
                .andExpect(jsonPath("$.transferCount").value(1))
                .andExpect(jsonPath("$.cardRevenue").value(150000))
                .andExpect(jsonPath("$.cardCount").value(1));
    }

    @Test
    @Transactional
    void dailyPaymentMethodRevenueBucketsByVietnamDayAndScopesBranch() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), otherBranch = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,'FNB_RESTAURANT','ACTIVE')", tenant, "T-" + tenant, "Test");
        db.update("insert into branches(id,tenant_id,code,name) values (?,?,?,'B1'), (?,?,?,'B2')", branch, tenant, "B1-" + branch, otherBranch, tenant, "B2-" + otherBranch);
        insertPayment(tenant, branch, "CASH", 50000, "SUCCESS", "'2026-11-15T05:00:00Z'::timestamptz");
        insertPayment(tenant, branch, "TRANSFER", 80000, "SUCCESS", "'2026-11-15T10:00:00Z'::timestamptz");
        insertPayment(tenant, branch, "CASH", 99999, "FAILED", "'2026-11-15T11:00:00Z'::timestamptz");
        insertPayment(tenant, otherBranch, "CARD", 77777, "SUCCESS", "'2026-11-15T11:00:00Z'::timestamptz");
        // 17:30 UTC on 2026-11-15 is 00:30 +07:00 on 2026-11-16
        insertPayment(tenant, branch, "CARD", 120000, "SUCCESS", "'2026-11-15T17:30:00Z'::timestamptz");

        String owner = token(tenant, branch, "ROLE_BUSINESS_OWNER");
        String staff = token(tenant, branch, "ROLE_STAFF");
        String url = "/api/v1/analytics/revenue/payment-methods";
        mvc.perform(get(url).param("branchId", branch.toString()).param("startDate", "2026-11-15").param("endDate", "2026-11-16").header("Authorization", owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].date").value("2026-11-15"))
                .andExpect(jsonPath("$[0].cashRevenue").value(50000))
                .andExpect(jsonPath("$[0].transferRevenue").value(80000))
                .andExpect(jsonPath("$[0].cardRevenue").value(0))
                .andExpect(jsonPath("$[0].totalRevenue").value(130000))
                .andExpect(jsonPath("$[0].totalCount").value(2))
                .andExpect(jsonPath("$[1].date").value("2026-11-16"))
                .andExpect(jsonPath("$[1].cardRevenue").value(120000))
                .andExpect(jsonPath("$[1].cardCount").value(1))
                .andExpect(jsonPath("$[1].totalRevenue").value(120000));
        mvc.perform(get(url).param("branchId", branch.toString()).param("startDate", "2026-11-15").param("endDate", "2026-11-16").header("Authorization", staff))
                .andExpect(status().isForbidden());
        mvc.perform(get(url).param("branchId", otherBranch.toString()).param("startDate", "2026-11-15").param("endDate", "2026-11-16").header("Authorization", owner))
                .andExpect(status().isNotFound());
        mvc.perform(get(url).param("branchId", branch.toString()).param("startDate", "2026-11-16").param("endDate", "2026-11-15").header("Authorization", owner))
                .andExpect(status().isBadRequest());
    }

    private void insertPayment(UUID tenant, UUID branch, String method, int amount, String paymentStatus, String recordedAtSql) {
        UUID orderId = UUID.randomUUID();
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,subtotal,total_amount) values (?,?,?,?,'COMPLETED',?,?)",
                orderId, tenant, branch, "ORD-" + orderId, amount, amount);
        db.update("insert into payment_records(tenant_id,order_id,idempotency_key,payment_method,amount_paid,payment_status,recorded_at) values (?,?,?,?,?,?," + recordedAtSql + ")",
                tenant, orderId, "key-" + orderId, method, amount, paymentStatus);
    }

    private String token(UUID tenant, UUID branch, String role) {
        User user = User.builder().tenantId(tenant).username("test").fullName("Test").status("ACTIVE").roles(Set.of(role)).branchIds(Set.of(branch)).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        return "Bearer " + tokens.generateToken(user);
    }
}
