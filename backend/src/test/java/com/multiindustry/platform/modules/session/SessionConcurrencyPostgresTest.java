package com.multiindustry.platform.modules.session;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class SessionConcurrencyPostgresTest {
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
    void twentyConcurrentStartsProduceOneSessionAndOneOrder() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), resource = UUID.randomUUID(), policy = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "T" + tenant, "Test", "ENTERTAINMENT_BILLIARDS", "ACTIVE");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, "HQ", "HQ");
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,15,60000,'CEILING',true)", policy, tenant, "Giá test");
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id) values (?,?,?,?,?,'TABLE_BILLIARDS',4,'AVAILABLE',0,?)", resource, tenant, branch, "B1", "Bàn", policy);
        User user = User.builder().tenantId(tenant).username("test").fullName("Test").status("ACTIVE")
                .roles(Set.of("ROLE_BUSINESS_OWNER")).branchIds(Set.of(branch)).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        String auth = "Bearer " + tokens.generateToken(user);
        String body = "{\"resourceId\":\"" + resource + "\",\"branchId\":\"" + branch + "\",\"pricingPolicyId\":\"" + policy + "\"}";
        CountDownLatch ready = new CountDownLatch(20), start = new CountDownLatch(1);
        var results = new ArrayList<Integer>();
        try (var executor = Executors.newFixedThreadPool(20)) {
            var tasks = new ArrayList<java.util.concurrent.Future<Integer>>();
            for (int i = 0; i < 20; i++) {
                tasks.add(executor.submit(() -> {
                    ready.countDown();
                    if (!start.await(15, TimeUnit.SECONDS)) throw new IllegalStateException("start timeout");
                    return mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth)
                            .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
                }));
            }
            assertTrue(ready.await(15, TimeUnit.SECONDS));
            start.countDown();
            for (var task : tasks) results.add(task.get(60, TimeUnit.SECONDS));
        }
        assertEquals(1, results.stream().filter(code -> code == 201).count());
        assertEquals(19, results.stream().filter(code -> code == 409).count());
        assertEquals(1, db.queryForObject("select count(*) from sessions where resource_id=? and status='ACTIVE'", Integer.class, resource));
        assertEquals(1, db.queryForObject("select count(*) from orders where resource_id=?", Integer.class, resource));
        UUID session = db.queryForObject("select id from sessions where resource_id=?", UUID.class, resource);
        assertEquals(1, db.queryForObject("select count(*) from orders o join sessions s on s.id=o.session_id and s.order_id=o.id where s.id=?", Integer.class, session));
        assertEquals(session, db.queryForObject("select current_session_id from operational_resources where id=?", UUID.class, resource));

        assertThrows(DataIntegrityViolationException.class, () -> db.update("insert into sessions (tenant_id,branch_id,resource_id,pricing_policy_id,pricing_snapshot,start_time,status) select tenant_id,branch_id,resource_id,pricing_policy_id,pricing_snapshot,start_time,status from sessions where id=?", session));
        db.update("update sessions set start_time=current_timestamp - interval '61 minutes' where id=?", session);
        mvc.perform(post("/api/v1/sessions/" + session + "/end").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/sessions/" + session + "/end").header("Authorization", auth)).andExpect(status().isConflict());
        assertEquals(0, new BigDecimal("120000.00").compareTo(db.queryForObject("select time_charge from orders where session_id=?", BigDecimal.class, session)));
    }
}
