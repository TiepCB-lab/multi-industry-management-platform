package com.multiindustry.platform.modules.order;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.tenant.domain.IndustryType;
import com.multiindustry.platform.modules.tenant.domain.Tenant;
import com.multiindustry.platform.modules.tenant.domain.Branch;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import com.multiindustry.platform.modules.tenant.repository.TenantRepository;
import jakarta.persistence.EntityManager;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class OrderPostgresIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JwtTokenProvider tokens;
    @Autowired TenantRepository tenants;
    @Autowired BranchRepository branches;
    @Autowired OrderRepository orders;
    @Autowired EntityManager em;
    @Autowired org.springframework.jdbc.core.JdbcTemplate db;
    private final JsonMapper json = JsonMapper.builder().build();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry props) {
        props.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        props.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        props.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
        props.add("spring.flyway.locations", () -> System.getenv().getOrDefault("MIMP_TEST_FLYWAY_LOCATIONS", "classpath:db/migration"));
    }

    @Test
    void persistsSnapshotAndRejectsEditsOutsideScopeOrAfterClose() throws Exception {
        Tenant tenant = tenants.saveAndFlush(Tenant.builder().code("T" + UUID.randomUUID()).name("Test")
                .industryType(IndustryType.FNB_RESTAURANT).build());
        Branch branch = branches.saveAndFlush(Branch.builder().tenantId(tenant.getId()).code("HQ").name("HQ").build());
        User user = User.builder().tenantId(tenant.getId()).username("test").fullName("Test").status("ACTIVE")
                .roles(Set.of("ROLE_BUSINESS_OWNER")).branchIds(Set.of(branch.getId())).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        String auth = "Bearer " + tokens.generateToken(user);
        String productBody = "{\"code\":\"CAFE\",\"name\":\"Cafe\",\"category\":\"Drink\",\"unit\":\"cup\",\"basePrice\":25000,\"itemType\":\"PRODUCT\",\"isActive\":true}";
        String product = mvc.perform(post("/api/v1/catalog/items").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content(productBody)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String productId = json.readTree(product).get("id").asText();
        String created = mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch.getId() + "\",\"totalAmount\":1}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.totalAmount").value(0)).andReturn().getResponse().getContentAsString();
        String orderId = json.readTree(created).get("id").asText();
        String added = mvc.perform(post("/api/v1/orders/" + orderId + "/items").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"catalogItemId\":\"" + productId + "\",\"quantity\":2,\"unitPrice\":1}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalAmount").value(50000)).andReturn().getResponse().getContentAsString();
        String itemId = json.readTree(added).get("items").get(0).get("id").asText();
        mvc.perform(put("/api/v1/catalog/items/" + productId).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content(productBody.replace("25000", "30000"))).andExpect(status().isOk());
        em.flush(); em.clear();
        mvc.perform(put("/api/v1/orders/" + orderId + "/items/" + itemId).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"quantity\":3}")) .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].unitPrice").value(25000))
                .andExpect(jsonPath("$.totalAmount").value(75000));
        em.flush(); em.clear();
        mvc.perform(get("/api/v1/orders/" + orderId).header("Authorization", auth)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAmount").value(75000));
        String addedAgain = mvc.perform(post("/api/v1/orders/" + orderId + "/items").header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"catalogItemId\":\"" + productId + "\",\"quantity\":1}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalAmount").value(105000))
                .andReturn().getResponse().getContentAsString();
        String newItemId = json.readTree(addedAgain).get("items").get(1).get("id").asText();
        mvc.perform(delete("/api/v1/orders/" + orderId + "/items/" + newItemId).header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalAmount").value(75000));
        mvc.perform(put("/api/v1/orders/" + orderId + "/items/" + itemId).header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"quantity\":0}")).andExpect(status().isBadRequest());
        String table = mvc.perform(post("/api/v1/resources").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch.getId() + "\",\"code\":\"A1\",\"name\":\"Bàn 1\",\"resourceType\":\"TABLE_FNB\",\"capacity\":4,\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String tableId = json.readTree(table).get("id").asText();
        String tableOrder = "{\"branchId\":\"" + branch.getId() + "\",\"resourceId\":\"" + tableId + "\"}";
        mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(tableOrder))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.resourceId").value(tableId));
        mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(tableOrder))
                .andExpect(status().isConflict());
        User other = User.builder().tenantId(tenant.getId()).username("other").fullName("Other").status("ACTIVE")
                .roles(Set.of("ROLE_STAFF")).branchIds(Set.of()).build();
        other.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, other);
        mvc.perform(get("/api/v1/orders").param("branchId", branch.getId().toString()).param("status", "OPEN")
                .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[?(@.id=='" + orderId + "')].items[0].quantity").value(3));
        mvc.perform(get("/api/v1/orders").param("branchId", branch.getId().toString())
                .header("Authorization", "Bearer " + tokens.generateToken(other)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/orders/" + orderId).header("Authorization", "Bearer " + tokens.generateToken(other)))
                .andExpect(status().isNotFound());
        var order = orders.findById(UUID.fromString(orderId)).orElseThrow();
        order.setStatus(OrderStatus.PENDING_PAYMENT); orders.saveAndFlush(order);
        mvc.perform(delete("/api/v1/orders/" + orderId + "/items/" + itemId).header("Authorization", auth))
                .andExpect(status().isConflict());
    }
}
