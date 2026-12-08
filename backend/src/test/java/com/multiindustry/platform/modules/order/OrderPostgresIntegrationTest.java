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
    void listsOnlyAuthorizedBranchAndFiltersStatus() throws Exception {
        Tenant tenant = tenants.saveAndFlush(Tenant.builder().code("L" + UUID.randomUUID()).name("List")
                .industryType(IndustryType.FNB_RESTAURANT).build());
        Tenant foreign = tenants.saveAndFlush(Tenant.builder().code("L" + UUID.randomUUID()).name("Other")
                .industryType(IndustryType.FNB_RESTAURANT).build());
        Branch first = branches.saveAndFlush(Branch.builder().tenantId(tenant.getId()).code("A").name("A").build());
        Branch second = branches.saveAndFlush(Branch.builder().tenantId(tenant.getId()).code("B").name("B").build());
        Branch outside = branches.saveAndFlush(Branch.builder().tenantId(foreign.getId()).code("C").name("C").build());
        User user = User.builder().tenantId(tenant.getId()).username("list-test").fullName("Test").status("ACTIVE")
                .roles(Set.of("ROLE_STAFF")).branchIds(Set.of(first.getId())).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        String auth = "Bearer " + tokens.generateToken(user);
        String created = mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + first.getId() + "\"}")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String orderId = json.readTree(created).get("id").asString();
        db.update("insert into orders(tenant_id, branch_id, order_number, status) values (?, ?, ?, 'OPEN')",
                tenant.getId(), second.getId(), "OTHER-" + UUID.randomUUID());
        db.update("insert into orders(tenant_id, branch_id, order_number, status) values (?, ?, ?, 'OPEN')",
                foreign.getId(), outside.getId(), "FOREIGN-" + UUID.randomUUID());
        em.flush(); em.clear();
        mvc.perform(get("/api/v1/orders").param("branchId", first.getId().toString()).header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(orderId));
        mvc.perform(get("/api/v1/orders").param("branchId", first.getId().toString()).param("status", "COMPLETED").header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/v1/orders").param("branchId", second.getId().toString()).header("Authorization", auth)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/orders").param("branchId", outside.getId().toString()).header("Authorization", auth)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/orders").header("Authorization", auth)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/orders").param("branchId", first.getId().toString())).andExpect(status().isUnauthorized());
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
        String productId = json.readTree(product).get("id").asString();
        String created = mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch.getId() + "\",\"totalAmount\":1}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.totalAmount").value(0)).andReturn().getResponse().getContentAsString();
        String orderId = json.readTree(created).get("id").asString();
        String added = mvc.perform(post("/api/v1/orders/" + orderId + "/items").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"catalogItemId\":\"" + productId + "\",\"quantity\":2,\"unitPrice\":1}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalAmount").value(50000)).andReturn().getResponse().getContentAsString();
        String itemId = json.readTree(added).get("items").get(0).get("id").asString();
        mvc.perform(put("/api/v1/catalog/items/" + productId).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content(productBody.replace("25000", "30000").replace("\"Cafe\"", "\"Cafe moi\""))).andExpect(status().isOk());
        em.flush(); em.clear();
        mvc.perform(put("/api/v1/orders/" + orderId + "/items/" + itemId).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"quantity\":3}")) .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].unitPrice").value(25000))
                .andExpect(jsonPath("$.totalAmount").value(75000));
        em.flush(); em.clear();
        mvc.perform(get("/api/v1/orders/" + orderId).header("Authorization", auth)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAmount").value(75000))
                .andExpect(jsonPath("$.items[0].itemName").value("Cafe"));
        String addedAgain = mvc.perform(post("/api/v1/orders/" + orderId + "/items").header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"catalogItemId\":\"" + productId + "\",\"quantity\":1}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalAmount").value(105000))
                .andExpect(jsonPath("$.items[0].itemName").value("Cafe"))
                .andExpect(jsonPath("$.items[0].unitPrice").value(25000))
                .andExpect(jsonPath("$.items[1].itemName").value("Cafe moi"))
                .andExpect(jsonPath("$.items[1].unitPrice").value(30000))
                .andReturn().getResponse().getContentAsString();
        String newItemId = json.readTree(addedAgain).get("items").get(1).get("id").asString();
        em.flush(); em.clear();
        org.junit.jupiter.api.Assertions.assertEquals("Cafe", db.queryForObject("select item_name_snapshot from order_items where id = ?", String.class, UUID.fromString(itemId)));
        org.junit.jupiter.api.Assertions.assertEquals("Cafe moi", db.queryForObject("select item_name_snapshot from order_items where id = ?", String.class, UUID.fromString(newItemId)));
        org.junit.jupiter.api.Assertions.assertEquals(0, db.queryForObject("select unit_price_snapshot from order_items where id = ?", java.math.BigDecimal.class, UUID.fromString(itemId)).compareTo(new java.math.BigDecimal("25000")));
        org.junit.jupiter.api.Assertions.assertEquals(0, db.queryForObject("select unit_price_snapshot from order_items where id = ?", java.math.BigDecimal.class, UUID.fromString(newItemId)).compareTo(new java.math.BigDecimal("30000")));
        mvc.perform(delete("/api/v1/orders/" + orderId + "/items/" + newItemId).header("Authorization", auth))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalAmount").value(75000));
        mvc.perform(put("/api/v1/orders/" + orderId + "/items/" + itemId).header("Authorization", auth)
                .contentType(MediaType.APPLICATION_JSON).content("{\"quantity\":0}")).andExpect(status().isBadRequest());
        String table = mvc.perform(post("/api/v1/resources").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch.getId() + "\",\"code\":\"A1\",\"name\":\"Bàn 1\",\"resourceType\":\"TABLE_FNB\",\"capacity\":4,\"status\":\"AVAILABLE\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String tableId = json.readTree(table).get("id").asString();
        String tableOrder = "{\"branchId\":\"" + branch.getId() + "\",\"resourceId\":\"" + tableId + "\"}";
        mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(tableOrder))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.resourceId").value(tableId));
        mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(tableOrder))
                .andExpect(status().isConflict());
        User other = User.builder().tenantId(tenant.getId()).username("other").fullName("Other").status("ACTIVE")
                .roles(Set.of("ROLE_STAFF")).branchIds(Set.of()).build();
        other.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, other);
        mvc.perform(get("/api/v1/orders/" + orderId).header("Authorization", "Bearer " + tokens.generateToken(other)))
                .andExpect(status().isNotFound());
        var order = orders.findById(UUID.fromString(orderId)).orElseThrow();
        order.setStatus(OrderStatus.PENDING_PAYMENT); orders.saveAndFlush(order);
        mvc.perform(delete("/api/v1/orders/" + orderId + "/items/" + itemId).header("Authorization", auth))
                .andExpect(status().isConflict());
    }

    @Test
    void listsOrdersFilteredByStatusesDateRangeQueryAndLimit() throws Exception {
        Tenant tenant = tenants.saveAndFlush(Tenant.builder().code("OF" + UUID.randomUUID()).name("OrderFilter")
                .industryType(IndustryType.FNB_RESTAURANT).build());
        Branch branch = branches.saveAndFlush(Branch.builder().tenantId(tenant.getId()).code("HQ").name("HQ").build());
        User user = User.builder().tenantId(tenant.getId()).username("order-filter").fullName("Filter").status("ACTIVE")
                .roles(Set.of("ROLE_CASHIER")).branchIds(Set.of(branch.getId())).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        String auth = "Bearer " + tokens.generateToken(user);

        UUID o1 = UUID.randomUUID(), o2 = UUID.randomUUID(), o3 = UUID.randomUUID();
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,created_at,updated_at) values (?,?,?,'ORD-LIVE-01','OPEN','2026-12-08T10:00:00+07:00','2026-12-08T10:00:00+07:00')", o1, tenant.getId(), branch.getId());
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,created_at,updated_at) values (?,?,?,'ORD-HIST-99','COMPLETED','2026-12-08T08:00:00+07:00','2026-12-08T08:30:00+07:00')", o2, tenant.getId(), branch.getId());
        db.update("insert into orders(id,tenant_id,branch_id,order_number,status,created_at,updated_at) values (?,?,?,'ORD-OLD-01','CANCELLED','2026-12-01T08:00:00+07:00','2026-12-01T08:10:00+07:00')", o3, tenant.getId(), branch.getId());
        em.flush(); em.clear();

        mvc.perform(get("/api/v1/orders")
                        .param("branchId", branch.getId().toString())
                        .param("statuses", "COMPLETED", "CANCELLED")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(o2.toString()))
                .andExpect(jsonPath("$[1].id").value(o3.toString()));

        mvc.perform(get("/api/v1/orders")
                        .param("branchId", branch.getId().toString())
                        .param("statuses", "COMPLETED", "CANCELLED")
                        .param("from", "2026-12-08")
                        .param("to", "2026-12-08")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(o2.toString()));

        mvc.perform(get("/api/v1/orders")
                        .param("branchId", branch.getId().toString())
                        .param("q", "hist-99")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(o2.toString()));

        mvc.perform(get("/api/v1/orders")
                        .param("branchId", branch.getId().toString())
                        .param("statuses", "COMPLETED", "CANCELLED")
                        .param("limit", "1")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(o2.toString()));

        mvc.perform(get("/api/v1/orders")
                        .param("branchId", branch.getId().toString())
                        .param("from", "2026-12-09")
                        .param("to", "2026-12-08")
                        .header("Authorization", auth))
                .andExpect(status().isBadRequest());
    }
}
