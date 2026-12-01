package com.multiindustry.platform.modules.payment;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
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
class PaymentPostgresIntegrationTest {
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

    private String token(UUID tenant, UUID branch, String role) {
        User user = User.builder().tenantId(tenant).username("test").fullName("Test").status("ACTIVE")
                .roles(Set.of(role)).branchIds(Set.of(branch)).build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        return "Bearer " + tokens.generateToken(user);
    }

    @Test
    void paymentIsAtomicAndRetriesCannotDuplicate() throws Exception {
        UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), resource = UUID.randomUUID(), product = UUID.randomUUID();
        db.update("insert into tenants(id,code,name,industry_type,status) values (?,?,?,?,?)", tenant, "T" + tenant, "Test", "FNB_RESTAURANT", "ACTIVE");
        db.update("insert into branches(id,tenant_id,code,name,is_active) values (?,?,?,?,true)", branch, tenant, "HQ", "HQ");
        db.update("insert into operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version) values (?,?,?,?,?,'TABLE_FNB',4,'AVAILABLE',0)", resource, tenant, branch, "A1", "A1");
        db.update("insert into catalog_items(id,tenant_id,code,name,category,unit,base_price,item_type,is_active) values (?,?,?,?,?,?,?,'PRODUCT',true)", product, tenant, "C", "Cafe", "Drink", "cup", 25000);
        String auth = token(tenant, branch, "ROLE_CASHIER");
        String created = mvc.perform(post("/api/v1/orders").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"branchId\":\"" + branch + "\",\"resourceId\":\"" + resource + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String orderId = json.readTree(created).get("id").asText();
        String paymentPath = "/api/v1/orders/" + orderId + "/payments";
        String body = "{\"paymentMethod\":\"CASH\",\"amountPaid\":25000}";
        mvc.perform(post(paymentPath).header("Authorization", auth).header("Idempotency-Key", "before-checkout")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isConflict());
        mvc.perform(post("/api/v1/orders/" + orderId + "/checkout").header("Authorization", auth)).andExpect(status().isConflict());
        mvc.perform(post("/api/v1/orders/" + orderId + "/items").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"catalogItemId\":\"" + product + "\",\"quantity\":1}")) .andExpect(status().isOk());
        mvc.perform(post("/api/v1/orders/" + orderId + "/checkout").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(post(paymentPath).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
        mvc.perform(post(paymentPath).header("Authorization", auth).header("Idempotency-Key", "wrong-amount")
                .contentType(MediaType.APPLICATION_JSON).content(body.replace("25000", "1"))).andExpect(status().isBadRequest());
        mvc.perform(post(paymentPath).header("Authorization", token(tenant, branch, "ROLE_STAFF")).header("Idempotency-Key", "staff")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());

        db.execute("alter table payment_records add constraint test_payment_rollback check (idempotency_key <> 'force-failure')");
        mvc.perform(post(paymentPath).header("Authorization", auth).header("Idempotency-Key", "force-failure")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isInternalServerError());
        assertEquals("PENDING_PAYMENT", db.queryForObject("select status from orders where id=?", String.class, UUID.fromString(orderId)));
        assertEquals("OCCUPIED", db.queryForObject("select status from operational_resources where id=?", String.class, resource));
        assertEquals(0, db.queryForObject("select count(*) from payment_records where order_id=?", Integer.class, UUID.fromString(orderId)));
        db.execute("alter table payment_records drop constraint test_payment_rollback");

        CountDownLatch ready = new CountDownLatch(2), start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var task = (java.util.concurrent.Callable<String>) () -> {
                ready.countDown();
                if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("timeout");
                return mvc.perform(post(paymentPath).header("Authorization", auth).header("Idempotency-Key", "same-key")
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk())
                        .andReturn().getResponse().getContentAsString();
            };
            var first = executor.submit(task);
            var second = executor.submit(task);
            assertTrue(ready.await(10, TimeUnit.SECONDS));
            start.countDown();
            var firstResult = json.readTree(first.get(30, TimeUnit.SECONDS));
            var secondResult = json.readTree(second.get(30, TimeUnit.SECONDS));
            assertEquals(firstResult.get("paymentId").asText(), secondResult.get("paymentId").asText());
            assertTrue(firstResult.get("resourceReleased").asBoolean());
        }
        assertEquals(1, db.queryForObject("select count(*) from payment_records where order_id=?", Integer.class, UUID.fromString(orderId)));
        assertEquals("COMPLETED", db.queryForObject("select status from orders where id=?", String.class, UUID.fromString(orderId)));
        assertEquals("AVAILABLE", db.queryForObject("select status from operational_resources where id=?", String.class, resource));
        mvc.perform(post(paymentPath).header("Authorization", auth).header("Idempotency-Key", "same-key")
                .contentType(MediaType.APPLICATION_JSON).content(body.replace("CASH", "CARD"))).andExpect(status().isConflict());
        mvc.perform(post(paymentPath).header("Authorization", auth).header("Idempotency-Key", "new-key")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isConflict());
        mvc.perform(post("/api/v1/orders/" + orderId + "/items").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                .content("{\"catalogItemId\":\"" + product + "\",\"quantity\":1}")) .andExpect(status().isConflict());
    }
}
