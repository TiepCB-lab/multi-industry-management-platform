package com.multiindustry.platform.modules.session;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import java.util.Set;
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
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class SessionPostgresIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JwtTokenProvider tokens;
    @Autowired JdbcTemplate db;
    private final JsonMapper json = JsonMapper.builder().build();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry props) {
        props.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        props.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        props.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
        props.add("spring.flyway.locations", () -> System.getenv().getOrDefault("MIMP_TEST_FLYWAY_LOCATIONS", "classpath:db/migration"));
    }

    private String token(UUID tenant, Set<UUID> branches) {
        User user = User.builder().tenantId(tenant).username("test").fullName("Test").status("ACTIVE")
                .roles(Set.of("ROLE_BUSINESS_OWNER")).branchIds(branches).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        return "Bearer " + tokens.generateToken(user);
    }

    @Test
    void proratedSnapshotUsesActualSecondsAfterPolicyChanges() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), resource = UUID.randomUUID(), policy = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "P" + tenant, "Test", "ENTERTAINMENT_KARAOKE", "ACTIVE");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, "HQ", "HQ");
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,0,60000,'PRORATED',true)", policy, tenant, "Giá giờ");
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id) values (?,?,?,?,?,'ROOM_KARAOKE',4,'AVAILABLE',0,?)", resource, tenant, branch, "P1", "Phòng", policy);
        db.update("update operational_resources set pricing_policy_id=null where id=?", resource);
        UUID otherTenant = UUID.randomUUID(), otherPolicy = UUID.randomUUID(), inactivePolicy = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", otherTenant, "P" + otherTenant, "Other", "ENTERTAINMENT_KARAOKE", "ACTIVE");
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,0,60000,'PRORATED',true)", otherPolicy, otherTenant, "Khác");
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,0,60000,'PRORATED',false)", inactivePolicy, tenant, "Ngừng");
        String auth = token(tenant, Set.of(branch));
        String body = "{\"resourceId\":\"" + resource + "\",\"branchId\":\"" + branch + "\",\"pricingPolicyId\":\"" + policy + "\"}";
        mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"resourceId\":\"" + resource + "\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content(body.replace(policy.toString(), UUID.randomUUID().toString()))).andExpect(status().isBadRequest());
        for (UUID invalidPolicy : List.of(otherPolicy, inactivePolicy)) {
            mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                    .content(body.replace(policy.toString(), invalidPolicy.toString()))).andExpect(status().isBadRequest());
        }
        String created = mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        UUID sessionId = UUID.fromString(json.readTree(created).get("id").asString());
        UUID orderId = UUID.fromString(json.readTree(created).get("orderId").asString());
        db.update("update sessions set start_time=date_trunc('second',now()) - interval '5 minutes' where id=?", sessionId);
        db.update("update pricing_policies set rate_per_unit=120000,rounding_mode='CEILING' where id=?", policy);
        String ended = mvc.perform(post("/api/v1/sessions/" + sessionId + "/end").header("Authorization", auth))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        Long actualSeconds = db.queryForObject("select floor(extract(epoch from (end_time-start_time)))::bigint from sessions where id=?", Long.class, sessionId);
        assertEquals(actualSeconds.longValue(), json.readTree(ended).get("elapsedSeconds").asLong());
        var expected = db.queryForObject("select round(60000 * floor(extract(epoch from (end_time-start_time))) / 3600,2) from sessions where id=?", java.math.BigDecimal.class, sessionId);
        assertEquals(0, expected.compareTo(db.queryForObject("select time_charge from orders where id=?", java.math.BigDecimal.class, orderId)));
    }

    @Test
    void opensAtomicallyUsesSnapshotAndSerializesEndAndCancel() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), resource = UUID.randomUUID(), policy = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "T" + tenant, "Test", "ENTERTAINMENT_BILLIARDS", "ACTIVE");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, "HQ", "HQ");
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,15,60000,'CEILING',true)", policy, tenant, "Giá \"cuối tuần\"");
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id) values (?,?,?,?,?,'TABLE_BILLIARDS',4,'AVAILABLE',0,?)", resource, tenant, branch, "B1", "Bàn", policy);
        String auth = token(tenant, Set.of(branch));
        String startBody = "{\"resourceId\":\"" + resource + "\",\"branchId\":\"" + branch + "\",\"pricingPolicyId\":\"" + policy + "\"}";

        db.execute("alter table orders add constraint test_session_rollback check (tenant_id <> '" + tenant + "'::uuid or order_number not like 'ORD-%')");
        mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(startBody))
                .andExpect(status().isInternalServerError());
        assertEquals(0, db.queryForObject("select count(*) from sessions where resource_id=?", Integer.class, resource));
        assertEquals("AVAILABLE", db.queryForObject("select status from operational_resources where id=?", String.class, resource));
        db.execute("alter table orders drop constraint test_session_rollback");

        String created = mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(startBody))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("ACTIVE")).andReturn().getResponse().getContentAsString();
        String sessionId = json.readTree(created).get("id").asString();
        String orderId = json.readTree(created).get("orderId").asString();
        assertEquals(1, db.queryForObject("select count(*) from orders where id=? and session_id=?", Integer.class, UUID.fromString(orderId), UUID.fromString(sessionId)));
        mvc.perform(get("/api/v1/sessions/" + sessionId).header("Authorization", token(tenant, Set.of()))) .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/sessions/" + sessionId).header("Authorization", token(UUID.randomUUID(), Set.of(branch)))
                .header("X-Tenant-Id", tenant.toString())).andExpect(status().isNotFound());
        db.update("update sessions set start_time=current_timestamp - interval '61 minutes' where id=?", UUID.fromString(sessionId));
        db.update("update pricing_policies set rate_per_unit=99000 where id=?", policy);

        CountDownLatch ready = new CountDownLatch(2), start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var task = (java.util.concurrent.Callable<Integer>) () -> {
                ready.countDown();
                if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("timeout");
                return mvc.perform(post("/api/v1/sessions/" + sessionId + "/end").header("Authorization", auth))
                        .andReturn().getResponse().getStatus();
            };
            var a = executor.submit(task); var b = executor.submit(task);
            assertTrue(ready.await(10, TimeUnit.SECONDS)); start.countDown();
            assertEquals(Set.of(200, 409), Set.of(a.get(30, TimeUnit.SECONDS), b.get(30, TimeUnit.SECONDS)));
        }
        assertEquals(0, new java.math.BigDecimal("120000.00").compareTo(db.queryForObject("select time_charge from orders where id=?", java.math.BigDecimal.class, UUID.fromString(orderId))));
        assertEquals("PENDING_PAYMENT", db.queryForObject("select status from orders where id=?", String.class, UUID.fromString(orderId)));
        mvc.perform(post("/api/v1/sessions/" + sessionId + "/cancel").header("Authorization", auth)).andExpect(status().isConflict());

        UUID secondResource = UUID.randomUUID();
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id) values (?,?,?,?,?,'TABLE_BILLIARDS',4,'AVAILABLE',0,?)", secondResource, tenant, branch, "B2", "Bàn 2", policy);
        String second = mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"resourceId\":\"" + secondResource + "\",\"branchId\":\"" + branch + "\",\"pricingPolicyId\":\"" + policy + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String secondSession = json.readTree(second).get("id").asString();
        String secondOrder = json.readTree(second).get("orderId").asString();
        UUID product = UUID.randomUUID();
        db.update("insert into catalog_items(id,tenant_id,code,name,category,unit,base_price,item_type,is_active) values (?,?,?,?,?,?,?,'PRODUCT',true)", product, tenant, "C1", "Nước", "Drink", "cup", 25000);
        String added = mvc.perform(post("/api/v1/orders/" + secondOrder + "/items").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"catalogItemId\":\"" + product + "\",\"quantity\":1}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String itemId = json.readTree(added).get("items").get(0).get("id").asString();
        mvc.perform(post("/api/v1/sessions/" + secondSession + "/cancel").header("Authorization", auth)).andExpect(status().isConflict());
        mvc.perform(delete("/api/v1/orders/" + secondOrder + "/items/" + itemId).header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/sessions/" + secondSession + "/cancel").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        assertEquals("CANCELLED", db.queryForObject("select status from orders where id=?", String.class, UUID.fromString(secondOrder)));
        assertEquals("AVAILABLE", db.queryForObject("select status from operational_resources where id=?", String.class, secondResource));
        mvc.perform(post("/api/v1/sessions/" + secondSession + "/end").header("Authorization", auth)).andExpect(status().isConflict());
    }

    @Test
    void listsSessionsFilteredByStatusesDateRangeAndLimit() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), resource = UUID.randomUUID(), policy = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "F" + tenant, "Filter", "ENTERTAINMENT_KARAOKE", "ACTIVE");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, "HQ", "HQ");
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,0,60000,'PRORATED',true)", policy, tenant, "Giá giờ");
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id) values (?,?,?,?,?,'ROOM_KARAOKE',4,'AVAILABLE',0,?)", resource, tenant, branch, "P1", "Phòng 1", policy);
        UUID o1 = UUID.randomUUID(), o2 = UUID.randomUUID(), o3 = UUID.randomUUID();
        UUID s1 = UUID.randomUUID(), s2 = UUID.randomUUID(), s3 = UUID.randomUUID();
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status) values (?,?,?,?,'OPEN')", o1, tenant, branch, "ORD-F1");
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status) values (?,?,?,?,'COMPLETED')", o2, tenant, branch, "ORD-F2");
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status) values (?,?,?,?,'CANCELLED')", o3, tenant, branch, "ORD-F3");
        db.update("insert into sessions(id,tenant_id,branch_id,resource_id,order_id,pricing_policy_id,pricing_snapshot,start_time,status) values (?,?,?,?,?,?, '{}'::jsonb, '2026-12-08T10:00:00+07:00', 'ACTIVE')", s1, tenant, branch, resource, o1, policy);
        db.update("insert into sessions(id,tenant_id,branch_id,resource_id,order_id,pricing_policy_id,pricing_snapshot,start_time,end_time,status) values (?,?,?,?,?,?, '{}'::jsonb, '2026-12-08T09:00:00+07:00', '2026-12-08T09:30:00+07:00', 'COMPLETED')", s2, tenant, branch, resource, o2, policy);
        db.update("insert into sessions(id,tenant_id,branch_id,resource_id,order_id,pricing_policy_id,pricing_snapshot,start_time,end_time,status) values (?,?,?,?,?,?, '{}'::jsonb, '2026-12-01T09:00:00+07:00', '2026-12-01T09:10:00+07:00', 'CANCELLED')", s3, tenant, branch, resource, o3, policy);
        String auth = token(tenant, Set.of(branch));

        mvc.perform(get("/api/v1/sessions")
                        .param("branchId", branch.toString())
                        .param("statuses", "COMPLETED", "CANCELLED")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(s2.toString()))
                .andExpect(jsonPath("$[1].id").value(s3.toString()));

        mvc.perform(get("/api/v1/sessions")
                        .param("branchId", branch.toString())
                        .param("statuses", "COMPLETED", "CANCELLED")
                        .param("from", "2026-12-08")
                        .param("to", "2026-12-08")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(s2.toString()));

        mvc.perform(get("/api/v1/sessions")
                        .param("branchId", branch.toString())
                        .param("statuses", "COMPLETED", "CANCELLED")
                        .param("limit", "1")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(s2.toString()));

        mvc.perform(get("/api/v1/sessions")
                        .param("branchId", branch.toString())
                        .param("from", "2026-12-09")
                        .param("to", "2026-12-08")
                        .header("Authorization", auth))
                .andExpect(status().isBadRequest());
    }
}
