package com.multiindustry.platform.modules.configuration;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import java.math.BigDecimal;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class ConfigurationPostgresTest {
    private static final String AUTH_HEADER = "Authorization";
    private static final String CONFIGURATIONS_PATH = "/api/v1/configurations/";
    private static final String DRAFTS_PATH = "/api/v1/configurations/drafts";
    private static final String ACTIVATE_SUFFIX = "/activate";
    private static final String SESSIONS_PATH = "/api/v1/sessions/";
    private static final String START_SESSION_PATH = "/api/v1/sessions/start";
    private static final String ROLE_BUSINESS_OWNER = "ROLE_BUSINESS_OWNER";
    private static final String TABLE_BILLIARDS = "TABLE_BILLIARDS";
    private static final String ACTIVE_VERSION_SQL = "select version from tenant_configurations where tenant_id=? and status='ACTIVE'";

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

    @Test
    void draftCreationRejectsUnauthorizedAndInvalidRules() throws Exception {
        Fixture fixture = createFixture(0);
        String owner = token(fixture.tenant, fixture.branch, ROLE_BUSINESS_OWNER);
        String staff = token(fixture.tenant, fixture.branch, "ROLE_CASHIER");
        String oldRules = rules(fixture.policy, true);

        mvc.perform(post(DRAFTS_PATH).header(AUTH_HEADER, staff).contentType(MediaType.APPLICATION_JSON)
                .content(draft("v0.1", oldRules))).andExpect(status().isForbidden());
        mvc.perform(post(DRAFTS_PATH).header(AUTH_HEADER, owner).contentType(MediaType.APPLICATION_JSON)
                .content(draft("v0.1", oldRules.replace("END_SESSION", "EXECUTE_SCRIPT")))).andExpect(status().isBadRequest());
    }

    @Test
    void activationPreservesSessionSnapshotAndRollsBackVersion() throws Exception {
        Fixture fixture = createFixture(3);
        UUID resource = fixture.resources[0], oldResource = fixture.resources[1], newResource = fixture.resources[2];
        String owner = token(fixture.tenant, fixture.branch, ROLE_BUSINESS_OWNER);
        String oldRules = rules(fixture.policy, true);

        String v1 = createDraft(owner, "v1.0", oldRules);
        mvc.perform(post("/api/v1/configurations/" + v1 + "/activate").header("Authorization", owner)).andExpect(status().isOk());
        String opened = mvc.perform(post("/api/v1/sessions/start").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON)
                .content("{\"resourceId\":\"" + resource + "\",\"branchId\":\"" + branch + "\",\"pricingPolicyId\":\"" + policy + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String session = json.readTree(opened).get("id").asString();
        String oldSession = start(owner, branch, oldResource, policy);
        String v2 = createDraft(owner, "v2.0", rules(policy, false));
        mvc.perform(post("/api/v1/configurations/" + v2 + "/activate").header("Authorization", owner)).andExpect(status().isOk());
        String newSession = start(owner, branch, newResource, policy);
        mvc.perform(post("/api/v1/sessions/" + oldSession + "/cancel").header("Authorization", owner)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/sessions/" + newSession + "/cancel").header("Authorization", owner)).andExpect(status().isConflict());
        db.update("update pricing_policies set rate_per_unit=99000 where id=?", policy);
        mvc.perform(post(CONFIGURATIONS_PATH + v1 + ACTIVATE_SUFFIX).header(AUTH_HEADER, owner)).andExpect(status().isOk());
        String opened = mvc.perform(post(START_SESSION_PATH).header(AUTH_HEADER, owner).contentType(MediaType.APPLICATION_JSON)
                .content("{\"resourceId\":\"" + resource + "\",\"branchId\":\"" + fixture.branch + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String session = json.readTree(opened).get("id").asText();
        String oldSession = start(owner, fixture.branch, oldResource);

        String v2 = createDraft(owner, "v2.0", rules(fixture.policy, false));
        mvc.perform(post(CONFIGURATIONS_PATH + v2 + ACTIVATE_SUFFIX).header(AUTH_HEADER, owner)).andExpect(status().isOk());
        String newSession = start(owner, fixture.branch, newResource);
        mvc.perform(post(SESSIONS_PATH + oldSession + "/cancel").header(AUTH_HEADER, owner)).andExpect(status().isOk());
        mvc.perform(post(SESSIONS_PATH + newSession + "/cancel").header(AUTH_HEADER, owner)).andExpect(status().isConflict());

        db.update("update pricing_policies set rate_per_unit=99000 where id=?", fixture.policy);
        db.update("update sessions set start_time=current_timestamp - interval '61 minutes' where id=?", UUID.fromString(session));
        mvc.perform(post(SESSIONS_PATH + session + "/end").header(AUTH_HEADER, owner)).andExpect(status().isOk());
        assertEquals(0, new BigDecimal("120000").compareTo(db.queryForObject("select time_charge from orders where session_id=?", BigDecimal.class, UUID.fromString(session))));
        assertTrue(db.queryForObject("select configuration_snapshot::text from sessions where id=?", String.class, UUID.fromString(session)).contains("CANCEL_SESSION"));

        mvc.perform(post(CONFIGURATIONS_PATH + "rollback/v1.0").header(AUTH_HEADER, owner)).andExpect(status().isOk());
        assertEquals("v1.0", db.queryForObject(ACTIVE_VERSION_SQL, String.class, fixture.tenant));
    }

    @Test
    void activationDatabaseFailureKeepsPreviousActiveVersion() throws Exception {
        Fixture fixture = createFixture(0);
        String owner = token(fixture.tenant, fixture.branch, ROLE_BUSINESS_OWNER);
        String oldRules = rules(fixture.policy, true);
        String v1 = createDraft(owner, "v1.0", oldRules);
        mvc.perform(post(CONFIGURATIONS_PATH + v1 + ACTIVATE_SUFFIX).header(AUTH_HEADER, owner)).andExpect(status().isOk());

        String failure = createDraft(owner, "v5.0", oldRules);
        db.execute("alter table tenant_configurations add constraint test_activation_rollback check (id <> '" + failure + "'::uuid or status <> 'ACTIVE')");
        try {
            mvc.perform(post(CONFIGURATIONS_PATH + failure + ACTIVATE_SUFFIX).header(AUTH_HEADER, owner)).andExpect(status().isInternalServerError());
            assertEquals("v1.0", db.queryForObject(ACTIVE_VERSION_SQL, String.class, fixture.tenant));
            assertEquals("DRAFT", db.queryForObject("select status from tenant_configurations where id=?", String.class, UUID.fromString(failure)));
        } finally {
            db.execute("alter table tenant_configurations drop constraint test_activation_rollback");
        }
    }

    @Test
    void concurrentActivationsLeaveSingleActiveConfiguration() throws Exception {
        Fixture fixture = createFixture(0);
        String owner = token(fixture.tenant, fixture.branch, ROLE_BUSINESS_OWNER);
        String oldRules = rules(fixture.policy, true);
        String v3 = createDraft(owner, "v3.0", oldRules), v4 = createDraft(owner, "v4.0", oldRules);
        CountDownLatch ready = new CountDownLatch(2), go = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(() -> activate(owner, v3, ready, go));
            var second = pool.submit(() -> activate(owner, v4, ready, go));
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            go.countDown();
            assertEquals(200, first.get(30, TimeUnit.SECONDS));
            assertEquals(200, second.get(30, TimeUnit.SECONDS));
        }
        assertEquals(1, db.queryForObject("select count(*) from tenant_configurations where tenant_id=? and status='ACTIVE'", Integer.class, fixture.tenant));
    }

    private Fixture createFixture(int resourceCount) {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), policy = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "T" + tenant, "Test", "ENTERTAINMENT_BILLIARDS", "ACTIVE");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, "HQ", "HQ");
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,15,60000,'CEILING',true)", policy, tenant, "Gia");
        UUID[] resources = new UUID[resourceCount];
        for (int i = 0; i < resourceCount; i++) {
            resources[i] = UUID.randomUUID();
            db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id) values (?,?,?,?,?,'TABLE_BILLIARDS',4,'AVAILABLE',0,?)",
                    resources[i], tenant, branch, "B" + (i + 1), "Ban", policy);
        }
        return new Fixture(tenant, branch, policy, resources);
    }

    private record Fixture(UUID tenant, UUID branch, UUID policy, UUID[] resources) {}

    private int activate(String auth, String id, CountDownLatch ready, CountDownLatch go) throws Exception {
        ready.countDown();
        if (!go.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("timeout");
        return mvc.perform(post(CONFIGURATIONS_PATH + id + ACTIVATE_SUFFIX).header(AUTH_HEADER, auth)).andReturn().getResponse().getStatus();
    }

    private String token(UUID tenant, UUID branch, String role) {
        User user = User.builder().tenantId(tenant).username("test").fullName("Test").status("ACTIVE").roles(Set.of(role)).branchIds(Set.of(branch)).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        return "Bearer " + tokens.generateToken(user);
    }

    private String start(String auth, UUID branch, UUID resource, UUID policy) throws Exception {
        String result = mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"resourceId\":\"" + resource + "\",\"branchId\":\"" + branch + "\",\"pricingPolicyId\":\"" + policy + "\"}"))
    private String start(String auth, UUID branch, UUID resource) throws Exception {
        String result = mvc.perform(post(START_SESSION_PATH).header(AUTH_HEADER, auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"resourceId\":\"" + resource + "\",\"branchId\":\"" + branch + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return json.readTree(result).get("id").asString();
    }

    private String createDraft(String auth, String version, String data) throws Exception {
        String result = mvc.perform(post(DRAFTS_PATH).header(AUTH_HEADER, auth).contentType(MediaType.APPLICATION_JSON)
                .content(draft(version, data))).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("DRAFT"))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(result).get("id").asString();
    }

    private String draft(String version, String data) { return "{\"version\":\"" + version + "\",\"schemaData\":" + data + "}"; }

    private String rules(UUID policy, boolean cancel) {
        String cancelRule = cancel ? ",{\"from\":\"ACTIVE\",\"event\":\"CANCEL_SESSION\",\"to\":\"CANCELLED\"}" : "";
        return "{\"enabledModules\":{\"moduleSessions\":true},\"resourceTypes\":[{\"code\":\"" + TABLE_BILLIARDS + "\",\"supportsSession\":true,\"defaultPricingPolicyId\":\"" + policy
                + "\"}],\"fsmRules\":[{\"from\":\"ACTIVE\",\"event\":\"END_SESSION\",\"to\":\"COMPLETED\"}" + cancelRule + "]}";
    }
}
