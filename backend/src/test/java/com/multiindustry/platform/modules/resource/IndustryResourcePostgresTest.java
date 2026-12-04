package com.multiindustry.platform.modules.resource;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
class IndustryResourcePostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired JwtTokenProvider tokens;
    private final JsonMapper json = JsonMapper.builder().build();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry props) {
        props.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        props.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        props.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
        props.add("spring.flyway.locations", () -> System.getenv().getOrDefault("MIMP_TEST_FLYWAY_LOCATIONS", "classpath:db/migration"));
    }

    @Test
    void restrictsResourcesAndConfigurationsForEachIndustry() throws Exception {
        mvc.perform(get("/api/v1/resources/allowed-type")).andExpect(status().isUnauthorized());
        String[] industries = {"FNB_RESTAURANT", "ENTERTAINMENT_BILLIARDS", "ENTERTAINMENT_KARAOKE", "FNB"};
        String[] types = {"TABLE_FNB", "TABLE_BILLIARDS", "ROOM_KARAOKE", "TABLE_FNB"};
        String[] allTypes = {"TABLE_FNB", "TABLE_BILLIARDS", "ROOM_KARAOKE"};
        for (int i = 0; i < industries.length; i++) {
            UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), policy = UUID.randomUUID();
            db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "T" + tenant, "Test", industries[i], "ACTIVE");
            db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?, 'HQ','HQ',true)", branch, tenant);
            db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,0,10000,'CEILING',true)", policy, tenant, "Gia");
            String owner = token(tenant, branch, "ROLE_BUSINESS_OWNER"), staff = token(tenant, branch, "ROLE_STAFF");
            mvc.perform(get("/api/v1/resources/allowed-type").header("Authorization", staff))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.resourceType").value(types[i]));
            String validDraft = null;
            for (String type : allTypes) {
                String payload = resource(branch, type, type);
                int expected = type.equals(types[i]) ? 201 : 400;
                String response = mvc.perform(post("/api/v1/resources").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(payload))
                        .andExpect(status().is(expected)).andReturn().getResponse().getContentAsString();
                if (expected == 201) {
                    String id = json.readTree(response).get("id").asString();
                    String other = type.equals("TABLE_FNB") ? "TABLE_BILLIARDS" : "TABLE_FNB";
                    mvc.perform(put("/api/v1/resources/" + id).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON)
                            .content(resource(branch, type, other))).andExpect(status().isBadRequest());
                }
                String schema = schema(type, policy);
                String draft = mvc.perform(post("/api/v1/configurations/drafts").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":\"v1." + java.util.Arrays.asList(allTypes).indexOf(type) + "\",\"schemaData\":" + schema + "}"))
                        .andExpect(status().is(type.equals(types[i]) ? 200 : 400)).andReturn().getResponse().getContentAsString();
                if (type.equals(types[i])) validDraft = json.readTree(draft).get("id").asString();
            }
            mvc.perform(post("/api/v1/configurations/" + validDraft + "/activate").header("Authorization", owner)).andExpect(status().isOk());
            mvc.perform(post("/api/v1/resources").header("Authorization", staff).contentType(MediaType.APPLICATION_JSON)
                    .content(resource(branch, "STAFF", types[i]))).andExpect(status().isForbidden());
            String wrong = types[i].equals("TABLE_FNB") ? "TABLE_BILLIARDS" : "TABLE_FNB";
            db.update("insert into tenant_configurations(id,tenant_id,version,schema_data,status) values (?,?,?,?::jsonb,'ARCHIVED')",
                    UUID.randomUUID(), tenant, "v9.9", schema(wrong, policy));
            mvc.perform(post("/api/v1/configurations/rollback/v9.9").header("Authorization", owner)).andExpect(status().isBadRequest());
            assertEquals(validDraft, db.queryForObject("select id::text from tenant_configurations where tenant_id=? and status='ACTIVE'", String.class, tenant));
        }
    }

    @Test
    void ambiguousLegacyIndustryNeedsReviewWithoutDeletingData() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,'ENTERTAINMENT','ACTIVE')", tenant, "T" + tenant, "Legacy");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?, 'HQ','HQ',true)", branch, tenant);
        String owner = token(tenant, branch, "ROLE_BUSINESS_OWNER");
        mvc.perform(get("/api/v1/resources/allowed-type").header("Authorization", owner)).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/resources").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON)
                .content(resource(branch, "B1", "TABLE_BILLIARDS"))).andExpect(status().isBadRequest());
        assertEquals("ENTERTAINMENT", db.queryForObject("select industry_type from tenants where id=?", String.class, tenant));
    }

    @Test
    void legacyWrongIndustryCannotStartButExistingSessionCanFinish() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), policy = UUID.randomUUID();
        UUID existing = UUID.randomUUID(), another = UUID.randomUUID(), session = UUID.randomUUID(), order = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,'FNB_RESTAURANT','ACTIVE')", tenant, "T" + tenant, "Legacy");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,'HQ','HQ',true)", branch, tenant);
        db.update("insert into pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active) values (?,?,?,'TIME_BASED',60,0,10000,'CEILING',true)", policy, tenant, "Gia");
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id,current_session_id) values (?,?,?,'OLD','Old','TABLE_BILLIARDS',4,'OCCUPIED',0,?,?)", existing, tenant, branch, policy, session);
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id) values (?,?,?,'NEW','New','TABLE_BILLIARDS',4,'AVAILABLE',0,?)", another, tenant, branch, policy);
        String price = "{\"policyId\":\"" + policy + "\",\"name\":\"Gia\",\"ratePerUnit\":10000,\"unitMinutes\":60,\"minimumMinutes\":0,\"roundingMode\":\"CEILING\"}";
        db.update("insert into sessions(id,tenant_id,branch_id,resource_id,order_id,pricing_policy_id,pricing_snapshot,start_time,status) values (?,?,?,?,?,?,?::jsonb,current_timestamp - interval '10 minutes','ACTIVE')", session, tenant, branch, existing, order, policy, price);
        db.update("insert into orders(id,tenant_id,branch_id,resource_id,session_id,order_number,status) values (?,?,?,?,?,?,'OPEN')", order, tenant, branch, existing, session, "O" + order);
        String owner = token(tenant, branch, "ROLE_BUSINESS_OWNER");
        mvc.perform(post("/api/v1/sessions/start").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch + "\",\"resourceId\":\"" + another + "\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/sessions/" + session + "/end").header("Authorization", owner)).andExpect(status().isOk());
        assertEquals("COMPLETED", db.queryForObject("select status from sessions where id=?", String.class, session));
        assertEquals("PENDING_PAYMENT", db.queryForObject("select status from orders where id=?", String.class, order));
    }

    private String token(UUID tenant, UUID branch, String role) {
        User user = User.builder().tenantId(tenant).username("test").fullName("Test").status("ACTIVE")
                .roles(Set.of(role)).branchIds(Set.of(branch)).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        return "Bearer " + tokens.generateToken(user);
    }

    private String resource(UUID branch, String code, String type) {
        return "{\"branchId\":\"" + branch + "\",\"code\":\"" + code + "\",\"name\":\"Test\",\"resourceType\":\"" + type + "\",\"capacity\":4,\"status\":\"AVAILABLE\"}";
    }

    private String schema(String type, UUID policy) {
        boolean sessions = !type.equals("TABLE_FNB");
        String price = sessions ? ",\"defaultPricingPolicyId\":\"" + policy + "\"" : "";
        String rules = sessions ? "{\"from\":\"ACTIVE\",\"event\":\"END_SESSION\",\"to\":\"COMPLETED\"}" : "";
        return "{\"enabledModules\":{\"moduleSessions\":" + sessions + "},\"resourceTypes\":[{\"code\":\"" + type
                + "\",\"supportsSession\":" + sessions + price + "}],\"fsmRules\":[" + rules + "]}";
    }
}
