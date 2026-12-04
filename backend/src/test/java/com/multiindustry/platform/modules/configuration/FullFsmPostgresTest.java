package com.multiindustry.platform.modules.configuration;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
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
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class FullFsmPostgresTest {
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
    void snapshotsOrderAndSessionRulesAndKeepsTransactionsClosable() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), policy = UUID.randomUUID();
        UUID billiards = UUID.randomUUID(), newTable = UUID.randomUUID(), product = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "T" + tenant, "Test", "ENTERTAINMENT_BILLIARDS", "ACTIVE");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, "HQ", "HQ");
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,15,60000,'CEILING',true)", policy, tenant, "Gia");
        insertResource(billiards, tenant, branch, "B1", "TABLE_BILLIARDS", policy);
        insertResource(newTable, tenant, branch, "B2", "TABLE_BILLIARDS", policy);
        db.update("insert into catalog_items(id,tenant_id,code,name,category,unit,base_price,item_type,is_active) values (?,?,?,?,?,?,?,'PRODUCT',true)", product, tenant, "P1", "Nuoc", "Drink", "cup", 25000);
        User user = User.builder().tenantId(tenant).username("owner").fullName("Owner").status("ACTIVE")
                .roles(Set.of("ROLE_BUSINESS_OWNER")).branchIds(Set.of(branch)).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        String auth = "Bearer " + tokens.generateToken(user);
        String full = schema(policy, true);
        draft(auth, "v0.1", full.replace("," + rule("PAYMENT_SUCCESS", "PENDING_PAYMENT", "COMPLETED"), ""), 400);
        draft(auth, "v0.2", full.replace("PAYMENT_SUCCESS", "RUN_SCRIPT"), 400);
        String v1 = draft(auth, "v1.0", full, 200);
        mvc.perform(post("/api/v1/configurations/" + v1 + "/activate").header("Authorization", auth)).andExpect(status().isOk());
        String sale = responseId(mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        String session = responseId(mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch + "\",\"resourceId\":\"" + billiards + "\",\"pricingPolicyId\":\"" + policy + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        assertEquals(Boolean.TRUE, db.queryForObject("select s.configuration_snapshot=o.configuration_snapshot from sessions s join orders o on o.id=s.order_id where s.id=?", Boolean.class, UUID.fromString(session)));
        String v2 = draft(auth, "v2.0", schema(policy, false), 200);
        mvc.perform(post("/api/v1/configurations/" + v2 + "/activate").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(put("/api/v1/resources/" + newTable).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch + "\",\"code\":\"B2\",\"name\":\"Ban\",\"resourceType\":\"TABLE_BILLIARDS\",\"capacity\":4,\"status\":\"MAINTENANCE\"}"))
                .andExpect(status().isConflict());
        String disabled = draft(auth, "v3.0", """
                {"enabledModules":{"moduleSessions":false},"resourceTypes":[],"fsmRules":[]}
                """, 200);
        mvc.perform(post("/api/v1/configurations/" + disabled + "/activate").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/sessions/start").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch + "\",\"resourceId\":\"" + newTable + "\",\"pricingPolicyId\":\"" + policy + "\"}"))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/v1/sessions/" + session + "/cancel").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/sessions/" + session).header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        mvc.perform(post("/api/v1/orders/" + sale + "/items").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"catalogItemId\":\"" + product + "\",\"quantity\":1}")).andExpect(status().isOk());
        mvc.perform(post("/api/v1/orders/" + sale + "/checkout").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/orders/" + sale + "/payments").header("Authorization", auth).header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content("{\"paymentMethod\":\"CASH\",\"amountPaid\":25000}")).andExpect(status().isOk());
        assertTrue(db.queryForObject("select configuration_snapshot::text from orders where id=?", String.class, UUID.fromString(sale)).contains("SET_MAINTENANCE"));
    }

    private void insertResource(UUID id, UUID tenant, UUID branch, String code, String type, UUID policy) {
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id) values (?,?,?,?,?,?,4,'AVAILABLE',0,?)", id, tenant, branch, code, "Ban", type, policy);
    }
    private String draft(String auth, String version, String schema, int status) throws Exception {
        String body = "{\"version\":\"" + version + "\",\"schemaData\":" + schema + "}";
        String response = mvc.perform(post("/api/v1/configurations/drafts").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().is(status)).andReturn().getResponse().getContentAsString();
        return status == 200 ? responseId(response) : null;
    }
    private String responseId(String response) { return json.readTree(response).get("id").asString(); }
    private String rule(String event, String from, String to) { return "{\"from\":\"" + from + "\",\"event\":\"" + event + "\",\"to\":\"" + to + "\"}"; }
    private String schema(UUID policy, boolean optional) {
        String[] required = { rule("END_SESSION", "ACTIVE", "COMPLETED"), rule("MODIFY_ITEMS", "OPEN", "OPEN"),
                rule("CHECKOUT_REQUEST", "OPEN", "PENDING_PAYMENT"), rule("PAYMENT_SUCCESS", "PENDING_PAYMENT", "COMPLETED"),
                rule("START_SESSION", "AVAILABLE", "OCCUPIED"), rule("ASSIGN_ORDER", "AVAILABLE", "OCCUPIED"),
                rule("RELEASE_RESOURCE", "OCCUPIED", "AVAILABLE"), rule("SET_AVAILABLE", "MAINTENANCE", "AVAILABLE"),
                rule("CANCEL_RESERVATION", "RESERVED", "AVAILABLE") };
        String extras = optional ? "," + rule("CANCEL_SESSION", "ACTIVE", "CANCELLED") + "," + rule("CANCEL_ORDER", "OPEN", "CANCELLED")
                + "," + rule("SET_MAINTENANCE", "AVAILABLE", "MAINTENANCE") : "";
        return "{\"enabledModules\":{\"moduleSessions\":true},\"resourceTypes\":[{\"code\":\"TABLE_BILLIARDS\",\"supportsSession\":true,\"defaultPricingPolicyId\":\"" + policy
                + "\"}],\"fsmRules\":[" + String.join(",", required) + extras + "]}";
    }
}
