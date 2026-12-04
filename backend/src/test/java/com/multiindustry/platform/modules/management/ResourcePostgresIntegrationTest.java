package com.multiindustry.platform.modules.management;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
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
import java.util.Set;
import java.util.UUID;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named="MIMP_TEST_POSTGRES_URL", matches=".+")
// The configured database must be disposable: tests run migrations and write data.
class ResourcePostgresIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JwtTokenProvider tokens;
    @Autowired JdbcTemplate jdbc;
    private final JsonMapper json = JsonMapper.builder().build();
    @DynamicPropertySource static void database(DynamicPropertyRegistry props) {
        props.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        props.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        props.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
        props.add("spring.flyway.locations", () -> System.getenv().getOrDefault("MIMP_TEST_FLYWAY_LOCATIONS", "classpath:db/migration"));
    }
    String token(UUID tenant, String role, Set<UUID> branches) {
        User user = User.builder().tenantId(tenant).username("integration").fullName("Integration")
                .status("ACTIVE").roles(Set.of(role)).branchIds(branches).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(jdbc, user);
        return "Bearer " + tokens.generateToken(user);
    }
    String id(String body) { return json.readTree(body).get("id").asString(); }
    String body(UUID branch, String code, String type, int capacity, String status) {
        return "{\"branchId\":\"" + branch + "\",\"code\":\"" + code + "\",\"name\":\"Room\",\"resourceType\":\"" + type + "\",\"capacity\":" + capacity + ",\"status\":\"" + status + "\"}";
    }
    @Test void pricingPolicyManagementAndResourceAssignmentAreTenantScoped() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        UUID tenant = jdbc.queryForObject("insert into tenants(code,name,industry_type) values (?, 'A', 'ENTERTAINMENT_BILLIARDS') returning id", UUID.class, "pa" + suffix);
        UUID otherTenant = jdbc.queryForObject("insert into tenants(code,name,industry_type) values (?, 'B', 'ENTERTAINMENT_BILLIARDS') returning id", UUID.class, "pb" + suffix);
        UUID branch = jdbc.queryForObject("insert into branches(tenant_id,code,name) values (?, 'A', 'A') returning id", UUID.class, tenant);
        UUID otherBranch = jdbc.queryForObject("insert into branches(tenant_id,code,name) values (?, 'B', 'B') returning id", UUID.class, otherTenant);
        String owner = token(tenant, "ROLE_BUSINESS_OWNER", Set.of(branch));
        String staff = token(tenant, "ROLE_STAFF", Set.of(branch));
        String outsider = token(otherTenant, "ROLE_BUSINESS_OWNER", Set.of(otherBranch));
        String payload = "{\"name\":\"Giá giờ\",\"unitDurationMinutes\":60,\"minimumDurationMinutes\":15,\"ratePerUnit\":60000.50,\"roundingMode\":\"CEILING\"}";
        mvc.perform(post("/api/v1/pricing-policies").header("Authorization", staff).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/pricing-policies").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(payload.replace("60000.50", "-1"))).andExpect(status().isBadRequest());
        String response = mvc.perform(post("/api/v1/pricing-policies").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ratePerUnit").value(60000.5)).andReturn().getResponse().getContentAsString();
        String policy = id(response);
        mvc.perform(put("/api/v1/pricing-policies/" + policy).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON)
                .content(payload.replace("CEILING", "PRORATED")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.roundingMode").value("PRORATED"));
        assertEquals("PRORATED", jdbc.queryForObject("select rounding_mode from pricing_policies where id=?", String.class, UUID.fromString(policy)));
        mvc.perform(put("/api/v1/pricing-policies/" + policy).header("Authorization", outsider).contentType(MediaType.APPLICATION_JSON).content(payload)).andExpect(status().isNotFound());
        String resource = body(branch, "B1", "TABLE_BILLIARDS", 4, "AVAILABLE").replace("}", ",\"pricingPolicyId\":\"" + policy + "\"}");
        mvc.perform(post("/api/v1/resources").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(resource))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.pricingPolicyId").value(policy));
        String foreign = body(otherBranch, "B2", "TABLE_BILLIARDS", 4, "AVAILABLE").replace("}", ",\"pricingPolicyId\":\"" + policy + "\"}");
        mvc.perform(post("/api/v1/resources").header("Authorization", outsider).contentType(MediaType.APPLICATION_JSON).content(foreign)).andExpect(status().isNotFound());
        assertEquals(1, jdbc.queryForObject("select count(*) from operational_resources where tenant_id=? and pricing_policy_id=?", Integer.class, tenant, UUID.fromString(policy)));
    }
    @Test void crudScopeAndActiveSessionAreEnforced() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0,8);
        UUID tenantA = jdbc.queryForObject("insert into tenants(code,name,industry_type) values (?, 'A', 'FNB_RESTAURANT') returning id", UUID.class, "ra"+suffix);
        UUID tenantB = jdbc.queryForObject("insert into tenants(code,name,industry_type) values (?, 'B', 'FNB_RESTAURANT') returning id", UUID.class, "rb"+suffix);
        UUID branchA = jdbc.queryForObject("insert into branches(tenant_id,code,name) values (?, 'A', 'A') returning id", UUID.class, tenantA);
        UUID branchOther = jdbc.queryForObject("insert into branches(tenant_id,code,name) values (?, 'B', 'B') returning id", UUID.class, tenantA);
        UUID branchB = jdbc.queryForObject("insert into branches(tenant_id,code,name) values (?, 'C', 'C') returning id", UUID.class, tenantB);
        String owner = token(tenantA,"ROLE_BUSINESS_OWNER",Set.of(branchA));
        String otherBranch = token(tenantA,"ROLE_BRANCH_MANAGER",Set.of(branchOther));
        String otherTenant = token(tenantB,"ROLE_BUSINESS_OWNER",Set.of(branchB));
        String staff = token(tenantA,"ROLE_STAFF",Set.of(branchA));
        String data = body(branchA,"B1","TABLE_FNB",4,"AVAILABLE");
        String response=mvc.perform(post("/api/v1/resources").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(data))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.capacity").value(4)).andReturn().getResponse().getContentAsString();
        UUID resource=UUID.fromString(id(response));
        mvc.perform(get("/api/v1/resources").param("branchId",branchA.toString()).header("Authorization",staff)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/v1/resources").param("branchId",branchA.toString()).param("resourceType","TABLE_BILLIARDS").header("Authorization",staff)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/v1/resources/"+resource).header("Authorization",otherBranch)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/resources/"+resource).header("Authorization",otherTenant)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/resources").param("branchId",branchOther.toString()).header("Authorization",owner)).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/resources").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(data)).andExpect(status().isConflict());
        mvc.perform(post("/api/v1/resources").header("Authorization",staff).contentType(MediaType.APPLICATION_JSON).content(data)).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/resources").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(branchA,"B2","TABLE_FNB",0,"AVAILABLE"))).andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/resources/"+resource).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(branchA,"B1","ROOM_KARAOKE",6,"MAINTENANCE"))).andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/resources/"+resource).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(branchA,"B1","TABLE_FNB",6,"MAINTENANCE"))).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("MAINTENANCE"));
        mvc.perform(put("/api/v1/resources/"+resource).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(branchA,"B1","TABLE_FNB",6,"AVAILABLE"))).andExpect(status().isOk());
        mvc.perform(put("/api/v1/resources/"+resource).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(branchA,"B1","TABLE_FNB",6,"OCCUPIED"))).andExpect(status().isConflict());
        UUID policy=jdbc.queryForObject("insert into pricing_policies(tenant_id,name,strategy_type) values (?, 'test', 'FIXED_PRICE') returning id", UUID.class, tenantA);
        UUID session=jdbc.queryForObject("insert into sessions(tenant_id,branch_id,resource_id,pricing_policy_id,pricing_snapshot,start_time,status) values (?,?,?,?, '{}'::jsonb,now(),'ACTIVE') returning id", UUID.class, tenantA,branchA,resource,policy);
        mvc.perform(put("/api/v1/resources/"+resource).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(data)).andExpect(status().isConflict());
        mvc.perform(delete("/api/v1/resources/"+resource).header("Authorization",owner)).andExpect(status().isConflict());
        assertEquals("ACTIVE",jdbc.queryForObject("select status from sessions where id=?",String.class,session));
        jdbc.update("update sessions set status='COMPLETED' where id=?",session);
        mvc.perform(delete("/api/v1/resources/"+resource).header("Authorization",owner)).andExpect(status().isConflict());
        UUID activeOrder=jdbc.queryForObject("insert into orders(tenant_id,branch_id,resource_id,order_number,status) values (?,?,?,?,'OPEN') returning id", UUID.class,tenantA,branchA,resource,"order-"+suffix);
        mvc.perform(put("/api/v1/resources/"+resource).header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(data)).andExpect(status().isConflict());
        assertEquals("OPEN",jdbc.queryForObject("select status from orders where id=?",String.class,activeOrder));
        response=mvc.perform(post("/api/v1/resources").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(body(branchA,"FREE","TABLE_FNB",2,"AVAILABLE"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String free=id(response);
        mvc.perform(delete("/api/v1/resources/"+free).header("Authorization",otherBranch)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/resources/"+free).header("Authorization",owner)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/resources/"+free).header("Authorization",owner)).andExpect(status().isNotFound());
    }
}
