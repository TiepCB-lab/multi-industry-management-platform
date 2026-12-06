package com.multiindustry.platform.modules.resource;

import com.multiindustry.platform.common.SecurityTestFixtures;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.CountDownLatch;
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
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named="MIMP_TEST_POSTGRES_URL", matches=".+")
class ResourceZonePostgresTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired JwtTokenProvider tokens;
    final JsonMapper json = JsonMapper.builder().build();
    @DynamicPropertySource static void database(DynamicPropertyRegistry p) {
        p.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        p.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        p.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
        p.add("spring.flyway.validate-on-migrate", () -> true);
    }
    String token(UUID tenant, UUID branch, String role) {
        User user = User.builder().tenantId(tenant).username("zone-" + UUID.randomUUID()).fullName("Zone test")
                .status("ACTIVE").roles(Set.of(role)).branchIds(Set.of(branch)).build();
        user.setId(UUID.randomUUID());
        SecurityTestFixtures.persistedUser(db, user);
        return "Bearer " + tokens.generateToken(user);
    }
    @Test void scopesZonesAndPreservesResourceWhenMovingOrDeleting() throws Exception {
        UUID tenant = db.queryForObject("insert into tenants(code,name,industry_type) values (?,'Test','FNB_RESTAURANT') returning id", UUID.class, UUID.randomUUID().toString());
        UUID branch = db.queryForObject("insert into branches(tenant_id,code,name) values (?,'A','A') returning id", UUID.class, tenant);
        UUID otherBranch = db.queryForObject("insert into branches(tenant_id,code,name) values (?,'B','B') returning id", UUID.class, tenant);
        UUID resource = db.queryForObject("insert into operational_resources(tenant_id,branch_id,code,name,resource_type,status) values (?,?,'T1','Table','TABLE_FNB','OCCUPIED') returning id", UUID.class, tenant, branch);
        String owner = token(tenant, branch, "ROLE_BUSINESS_OWNER");
        String cashier = token(tenant, branch, "ROLE_CASHIER");
        String base = "/api/v1/branches/" + branch + "/zones";
        mvc.perform(post(base).header("Authorization", cashier).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Tầng 1\",\"revision\":0}"))
                .andExpect(status().isForbidden());
        String created = mvc.perform(post(base).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Tầng 1\",\"revision\":0}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.revision").value(1)).andReturn().getResponse().getContentAsString();
        UUID zone = UUID.fromString(json.readTree(created).path("zones").get(0).path("id").asString());
        String view = "/api/v1/branches/" + branch + "/resource-operational-view";
        mvc.perform(get(view).header("Authorization", cashier)).andExpect(status().isOk())
                .andExpect(jsonPath("$.serverTime").exists()).andExpect(jsonPath("$.resources[0].state").value("INCONSISTENT"));
        mvc.perform(get("/api/v1/branches/" + otherBranch + "/resource-operational-view").header("Authorization", cashier)).andExpect(status().isNotFound());
        UUID order = db.queryForObject("insert into orders(tenant_id,branch_id,resource_id,order_number,status) values (?,?,?,?,'OPEN') returning id", UUID.class, tenant, branch, resource, UUID.randomUUID().toString());
        mvc.perform(get(view).header("Authorization", cashier)).andExpect(status().isOk())
                .andExpect(jsonPath("$.resources[0].state").value("OCCUPIED")).andExpect(jsonPath("$.resources[0].orderId").value(order.toString()));
        db.update("update orders set status='PENDING_PAYMENT' where id=?", order);
        mvc.perform(get(view).header("Authorization", cashier)).andExpect(status().isOk()).andExpect(jsonPath("$.resources[0].state").value("PENDING_PAYMENT"));
        UUID room = db.queryForObject("insert into operational_resources(tenant_id,branch_id,code,name,resource_type,status) values (?,?,'R1','Room','ROOM_KARAOKE','OCCUPIED') returning id", UUID.class, tenant, branch);
        UUID rate = db.queryForObject("insert into pricing_policies(tenant_id,name,strategy_type) values (?,'Rate','TIME_BASED') returning id", UUID.class, tenant);
        UUID roomOrder = db.queryForObject("insert into orders(tenant_id,branch_id,resource_id,order_number,status) values (?,?,?,?,'OPEN') returning id", UUID.class, tenant, branch, room, UUID.randomUUID().toString());
        UUID session = db.queryForObject("insert into sessions(tenant_id,branch_id,resource_id,order_id,pricing_policy_id,pricing_snapshot,start_time,status) values (?,?,?,?,?,'{}'::jsonb,current_timestamp,'ACTIVE') returning id", UUID.class, tenant, branch, room, roomOrder, rate);
        db.update("update orders set session_id=? where id=?", session, roomOrder);
        db.update("update operational_resources set current_session_id=? where id=?", session, room);
        String roomView = mvc.perform(get(view).header("Authorization", cashier)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var roomEntry = java.util.stream.StreamSupport.stream(json.readTree(roomView).path("resources").spliterator(), false)
                .filter(value -> room.toString().equals(value.path("resourceId").asString())).findFirst().orElseThrow();
        assertEquals("OCCUPIED", roomEntry.path("state").asString());
        assertEquals(session.toString(), roomEntry.path("sessionId").asString());
        assertFalse(roomEntry.path("startTime").isNull());
        db.update("update sessions set status='COMPLETED',end_time=current_timestamp where id=?", session);
        db.update("update operational_resources set current_session_id=null where id=?", room);
        db.update("update orders set status='PENDING_PAYMENT' where id=?", roomOrder);
        roomView = mvc.perform(get(view).header("Authorization", cashier)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        roomEntry = java.util.stream.StreamSupport.stream(json.readTree(roomView).path("resources").spliterator(), false)
                .filter(value -> room.toString().equals(value.path("resourceId").asString())).findFirst().orElseThrow();
        assertEquals("PENDING_PAYMENT", roomEntry.path("state").asString());
        assertEquals(roomOrder.toString(), roomEntry.path("orderId").asString());
        mvc.perform(post(base).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Tầng 2\",\"revision\":0}"))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/v1/branches/" + otherBranch + "/zones").header("Authorization", cashier)).andExpect(status().isNotFound());
        String assignment = "{\"zoneId\":\"" + zone + "\",\"version\":0}";
        mvc.perform(put("/api/v1/resources/" + resource + "/zone").header("Authorization", cashier).contentType(MediaType.APPLICATION_JSON).content(assignment)).andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/resources/" + resource + "/zone").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(assignment))
                .andExpect(status().isOk()).andExpect(jsonPath("$.zoneId").value(zone.toString())).andExpect(jsonPath("$.status").value("OCCUPIED"));
        String plans = "/api/v1/branches/" + branch + "/floor-plans/" + zone;
        mvc.perform(get(plans).header("Authorization", owner)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("FLOOR_PLAN_NOT_FOUND"));
        String item = "{\"id\":\"desk\",\"kind\":\"RESOURCE\",\"resourceId\":\"" + resource + "\",\"label\":\"Table\",\"x\":0,\"y\":0,\"width\":80,\"height\":70,\"rotation\":0,\"shape\":\"RECT\"}";
        String fixture = "{\"id\":\"wall\",\"kind\":\"WALL\",\"label\":\"Wall\",\"x\":0,\"y\":0,\"width\":100,\"height\":10,\"rotation\":0,\"shape\":\"RECT\"}";
        String plan = "{\"width\":1000,\"height\":640,\"schemaVersion\":1,\"version\":null,\"items\":[" + item + "," + fixture + "]}";
        mvc.perform(put(plans).header("Authorization", cashier).contentType(MediaType.APPLICATION_JSON).content(plan)).andExpect(status().isForbidden());
        try (var pool = Executors.newFixedThreadPool(2)) {
            var start = new CountDownLatch(1);
            var first = pool.submit(() -> { start.await(); return mvc.perform(put(plans).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(plan)).andReturn().getResponse().getStatus(); });
            var second = pool.submit(() -> { start.await(); return mvc.perform(put(plans).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(plan)).andReturn().getResponse().getStatus(); });
            start.countDown();
            assertEquals(Set.of(200, 409), Set.of(first.get(), second.get()));
        }
        mvc.perform(get(plans).header("Authorization", owner)).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(0));
        mvc.perform(put(plans).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(plan)).andExpect(status().isConflict());
        mvc.perform(put(plans).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(plan.replace("\"version\":null", "\"version\":0").replace(item + "," + fixture, item + "," + item))).andExpect(status().isBadRequest());
        mvc.perform(put(plans).header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content(plan.replace("\"version\":null", "\"version\":0").replace("\"x\":0", "\"x\":999"))).andExpect(status().isBadRequest());
        mvc.perform(delete(base + "/" + zone).param("version","0").param("revision","1").header("Authorization", owner)).andExpect(status().isConflict());
        mvc.perform(put("/api/v1/resources/" + resource + "/zone").header("Authorization", owner).contentType(MediaType.APPLICATION_JSON).content("{\"zoneId\":null,\"version\":1}"))
                .andExpect(status().isOk());
        mvc.perform(get(plans).header("Authorization", owner)).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.items[0].kind").value("WALL"));
        mvc.perform(delete(base + "/" + zone).param("version","0").param("revision","1").header("Authorization", owner)).andExpect(status().isNoContent());
        assertEquals("OCCUPIED", db.queryForObject("select status from operational_resources where id=?", String.class, resource));
        assertNull(db.queryForObject("select zone_id from operational_resources where id=?", UUID.class, resource));
    }
}
