package com.multiindustry.platform.modules.session;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.util.Set;
import java.util.UUID;

/**
 * WBS 4.4 — Fact sử dụng tài nguyên và E2E Entertainment.
 *
 * AC-02: Mở phiên Bàn Bida 01 → Trạng thái chuyển OCCUPIED → Tự sinh Order mở
 *        → Thêm 2 chai nước suối → Chơi 1 giờ 15 phút (75 phút) → Kết thúc phiên
 *        → Tính chính xác tiền giờ theo cấu hình và cộng gộp tiền nước
 *        → Thanh toán thành công (checkout) → Bàn giải phóng về AVAILABLE.
 *
 * Chạy khi có biến môi trường MIMP_TEST_POSTGRES_URL.
 */
@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class EntertainmentEndToEndAC02Test {

    @Autowired MockMvc mvc;
    @Autowired JwtTokenProvider tokenProvider;
    @Autowired JdbcTemplate db;

    private final JsonMapper json = JsonMapper.builder().build();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry props) {
        props.add("spring.datasource.url",      () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
        props.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
        props.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
        props.add("spring.flyway.locations",
                () -> System.getenv().getOrDefault("MIMP_TEST_FLYWAY_LOCATIONS", "classpath:db/migration"));
    }

    // ─── helpers ─────────────────────────────────────────────────────────────

    private String bearerToken(UUID tenant, UUID branch, String role) {
        User user = User.builder()
                .tenantId(tenant).username("cashier").fullName("Test Cashier")
                .status("ACTIVE").roles(Set.of(role)).branchIds(Set.of(branch))
                .build();
        user.setId(UUID.randomUUID());
        com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(db, user);
        return "Bearer " + tokenProvider.generateToken(user);
    }

    /** Seed tenant, branch, resource, time-based policy and catalog item. */
    private record EntertainmentFixture(UUID tenant, UUID branch, UUID resource, UUID policy, UUID product) {}

    private EntertainmentFixture seedFixture(String industry, String resourceType) {
        UUID tenant   = UUID.randomUUID();
        UUID branch   = UUID.randomUUID();
        UUID resource = UUID.randomUUID();
        UUID policy   = UUID.randomUUID();
        UUID product  = UUID.randomUUID();

        // 1. Tenant & Branch
        db.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,?,?)",
                tenant, "ENT-" + tenant, "Entertainment", industry, "ACTIVE");
        db.update("INSERT INTO branches(id,tenant_id,code,name,is_active) VALUES (?,?,?,?,true)",
                branch, tenant, "CN01", "Chi nhánh Bida 1");

        // 2. Chính sách giá: 15.000đ / block 15 phút (= 60.000đ / giờ), làm tròn CEILING
        db.update("INSERT INTO pricing_policies(id,tenant_id,name,strategy_type,unit_duration_minutes,minimum_duration_minutes,rate_per_unit,rounding_mode,is_active)" +
                  " VALUES (?,?,?,'TIME_BASED',15,15,15000,'CEILING',true)",
                policy, tenant, "Giá Bida Tiêu Chuẩn");

        // 3. Tài nguyên đúng ngành, đang trống
        db.update("INSERT INTO operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version,pricing_policy_id)" +
                  " VALUES (?,?,?,?,?,?,4,'AVAILABLE',0,?)",
                resource, tenant, branch, "RES-01", "Tài nguyên 01", resourceType, policy);

        // 4. Món F&B: 2 chai nước suối Aquafina 15.000đ / chai
        db.update("INSERT INTO catalog_items(id,tenant_id,code,name,category,unit,base_price,item_type,is_active)" +
                  " VALUES (?,?,?,?,?,?,?,'PRODUCT',true)",
                product, tenant, "WAT01", "Nước suối Aquafina", "Drink", "bottle", 15000);

        return new EntertainmentFixture(tenant, branch, resource, policy, product);
    }

    // ─── AC-02: Chu trình hoàn chỉnh Entertainment ───────────────────────────

    @ParameterizedTest
    @CsvSource({"ENTERTAINMENT_BILLIARDS,TABLE_BILLIARDS", "ENTERTAINMENT_KARAOKE,ROOM_KARAOKE"})
    void ac02SessionPlay75MinutesAddDrinksEndCheckoutResourceReleased(String industry, String resourceType) throws Exception {
        EntertainmentFixture fx = seedFixture(industry, resourceType);
        String auth = bearerToken(fx.tenant(), fx.branch(), "ROLE_CASHIER");

        // 1. Mở phiên Bàn Bida 01
        String startBody = String.format("{\"resourceId\":\"%s\",\"branchId\":\"%s\",\"pricingPolicyId\":\"%s\"}", fx.resource(), fx.branch(), fx.policy());
        String createdJson = mvc.perform(post("/api/v1/sessions/start")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(startBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.resourceId").value(fx.resource().toString()))
                .andReturn().getResponse().getContentAsString();

        JsonNode sessionNode = json.readTree(createdJson);
        String sessionId = sessionNode.get("id").asString();
        String orderId = sessionNode.get("orderId").asString();
        assertNotNull(orderId, "Phiên phải tự động gắn với 1 Order mở (DEC-01)");

        // Kiểm tra bàn chuyển sang OCCUPIED ngay lập tức
        assertEquals("OCCUPIED",
                db.queryForObject("SELECT status FROM operational_resources WHERE id=?",
                        String.class, fx.resource()),
                "Trạng thái bàn phải chuyển sang OCCUPIED khi mở phiên");

        // Chống race condition: không cho phép mở phiên thứ hai trên cùng một bàn (AC-03 guard)
        mvc.perform(post("/api/v1/sessions/start")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(startBody))
                .andExpect(status().isConflict());

        // 2. Thêm 2 chai nước suối vào Order mở
        String addDrinksBody = String.format("{\"catalogItemId\":\"%s\",\"quantity\":2}", fx.product());
        mvc.perform(post("/api/v1/orders/" + orderId + "/items")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(addDrinksBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.subtotal").value(30000))
                .andExpect(jsonPath("$.totalAmount").value(30000))
                .andExpect(jsonPath("$.items[0].itemName").value("Nước suối Aquafina"))
                .andExpect(jsonPath("$.items[0].quantity").value(2))
                .andExpect(jsonPath("$.items[0].unitPrice").value(15000));

        // 3. Giả lập chơi 1 giờ 15 phút (75 phút)
        db.update("UPDATE sessions SET start_time = CURRENT_TIMESTAMP - INTERVAL '75 minutes' WHERE id = ?",
                UUID.fromString(sessionId));

        // 4. Kết thúc phiên (End session)
        // 75 phút = đúng 5 block 15 phút × 15.000đ = 75.000đ tiền giờ
        String endResult = mvc.perform(post("/api/v1/sessions/" + sessionId + "/end")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.durationMinutes").value(75))
                .andExpect(jsonPath("$.timeCharge").value(75000))
                .andReturn().getResponse().getContentAsString();

        JsonNode endedSession = json.readTree(endResult);
        assertEquals(75, endedSession.get("durationMinutes").asInt());
        var startedAt = java.time.OffsetDateTime.parse(endedSession.get("startTime").asString());
        var endedAt = java.time.OffsetDateTime.parse(endedSession.get("endTime").asString());
        assertEquals(java.time.ZoneOffset.UTC, startedAt.getOffset());
        assertEquals(java.time.ZoneOffset.UTC, endedAt.getOffset());
        assertEquals(75, java.time.Duration.between(startedAt, endedAt).toMinutes());
        mvc.perform(post("/api/v1/sessions/" + sessionId + "/end").header("Authorization", auth))
                .andExpect(status().isConflict()).andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Kiểm tra Order đã được cập nhật: subtotal = 30.000, timeCharge = 75.000, total = 105.000
        String orderJson = mvc.perform(get("/api/v1/orders/" + orderId)
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_PAYMENT"))
                .andExpect(jsonPath("$.subtotal").value(30000))
                .andExpect(jsonPath("$.timeCharge").value(75000))
                .andExpect(jsonPath("$.totalAmount").value(105000))
                .andReturn().getResponse().getContentAsString();

        JsonNode checkedOrder = json.readTree(orderJson);
        assertEquals(30000, checkedOrder.get("subtotal").asInt(), "subtotal chỉ gồm tiền nước");
        assertEquals(75000, checkedOrder.get("timeCharge").asInt(), "timeCharge gồm 75 phút cước bida");
        assertEquals(105000, checkedOrder.get("totalAmount").asInt(), "totalAmount = nước + tiền giờ");

        // Bàn vẫn phải giữ OCCUPIED cho tới khi thanh toán thành công
        assertEquals("OCCUPIED",
                db.queryForObject("SELECT status FROM operational_resources WHERE id=?",
                        String.class, fx.resource()),
                "Bàn vẫn phải OCCUPIED chờ thanh toán");

        // Không cho phép kết thúc lần nữa (FSM Guard)
        mvc.perform(post("/api/v1/sessions/" + sessionId + "/end")
                        .header("Authorization", auth))
                .andExpect(status().isConflict());

        // 5. Thanh toán gộp (CASH) với Idempotency Key
        String payKey = "pay-ac02-" + orderId;
        String payBody = "{\"paymentMethod\":\"CASH\",\"amountPaid\":105000}";
        String payResult = mvc.perform(post("/api/v1/orders/" + orderId + "/payments")
                        .header("Authorization", auth)
                        .header("Idempotency-Key", payKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderStatus").value("COMPLETED"))
                .andExpect(jsonPath("$.resourceReleased").value(true))
                .andReturn().getResponse().getContentAsString();

        JsonNode pay = json.readTree(payResult);
        assertTrue(pay.get("transactionReference").asString().startsWith("TXN-SIM-"),
                "Mã giao dịch mô phỏng phải có prefix TXN-SIM-");

        // 6. Xác minh bàn được giải phóng về AVAILABLE
        assertEquals("AVAILABLE",
                db.queryForObject("SELECT status FROM operational_resources WHERE id=?",
                        String.class, fx.resource()),
                "Bàn phải trở về AVAILABLE sau thanh toán");
        assertNull(db.queryForObject("SELECT current_session_id FROM operational_resources WHERE id=?",
                        UUID.class, fx.resource()),
                "current_session_id của bàn phải được dọn sạch");

        // 7. Xác minh tính toàn vẹn của dữ liệu phục vụ Data Platform
        int payCount = db.queryForObject("SELECT COUNT(*) FROM payment_records WHERE order_id=?",
                Integer.class, UUID.fromString(orderId));
        assertEquals(1, payCount, "Phải có đúng 1 bản ghi thanh toán");

        BigDecimal dbTimeCharge = db.queryForObject("SELECT time_charge FROM orders WHERE id=?",
                BigDecimal.class, UUID.fromString(orderId));
        assertEquals(0, new BigDecimal("75000.00").compareTo(dbTimeCharge),
                "time_charge trong orders phải bằng đúng 75000.00");

        // 8. Idempotency retry thanh toán
        String retryResult = mvc.perform(post("/api/v1/orders/" + orderId + "/payments")
                        .header("Authorization", auth)
                        .header("Idempotency-Key", payKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payBody))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertEquals(pay.get("paymentId").asString(),
                json.readTree(retryResult).get("paymentId").asString(),
                "Thanh toán lại cùng Idempotency-Key phải trả về cùng paymentId mà không tạo thêm giao dịch");
    }

    // ─── AC-02 Cancelled: Hủy phiên giải phóng bàn không sinh cước ─────────────

    @Test
    void ac02CancelledSessionReleasesResourceWithoutCharging() throws Exception {
        EntertainmentFixture fx = seedFixture("ENTERTAINMENT_BILLIARDS", "TABLE_BILLIARDS");
        String auth = bearerToken(fx.tenant(), fx.branch(), "ROLE_BRANCH_MANAGER");

        // Mở phiên
        String startBody = String.format("{\"resourceId\":\"%s\",\"branchId\":\"%s\",\"pricingPolicyId\":\"%s\"}", fx.resource(), fx.branch(), fx.policy());
        String createdJson = mvc.perform(post("/api/v1/sessions/start")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(startBody))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode sessionNode = json.readTree(createdJson);
        String sessionId = sessionNode.get("id").asString();
        String orderId = sessionNode.get("orderId").asString();

        // Hủy phiên khi chưa gọi món
        mvc.perform(post("/api/v1/sessions/" + sessionId + "/cancel")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"))
                .andExpect(jsonPath("$.timeCharge").value(0));

        // Bàn phải về AVAILABLE ngay lập tức
        assertEquals("AVAILABLE",
                db.queryForObject("SELECT status FROM operational_resources WHERE id=?",
                        String.class, fx.resource()));

        // Order phải CANCELLED
        assertEquals("CANCELLED",
                db.queryForObject("SELECT status FROM orders WHERE id=?",
                        String.class, UUID.fromString(orderId)));
    }
}
