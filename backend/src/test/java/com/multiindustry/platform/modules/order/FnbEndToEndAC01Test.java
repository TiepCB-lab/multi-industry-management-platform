package com.multiindustry.platform.modules.order;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.Set;
import java.util.UUID;

/**
 * WBS 3.4 — Nghiệm thu F&B và fact doanh thu.
 *
 * AC-01: Chọn bàn → Thêm món → Chốt đơn → Thanh toán → Giải phóng bàn.
 * AC-02: Đơn hủy không tính vào doanh thu COMPLETED.
 * AC-03: Grain dữ liệu cho ETL: subtotal và time_charge tách bạch, không mất thông tin.
 *
 * Chạy khi có biến môi trường MIMP_TEST_POSTGRES_URL.
 */
@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "MIMP_TEST_POSTGRES_URL", matches = ".+")
class FnbEndToEndAC01Test {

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

    /** Seed tenant + branch + TABLE_FNB resource + catalog product vào DB và trả về IDs */
    private record Fixture(UUID tenant, UUID branch, UUID resource, UUID product) {}

    private Fixture seedFixture() {
        UUID tenant   = UUID.randomUUID();
        UUID branch   = UUID.randomUUID();
        UUID resource = UUID.randomUUID();
        UUID product  = UUID.randomUUID();

        db.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,?,?)",
                tenant, "FNB-" + tenant, "Nhà hàng Test 3.4", "FNB_RESTAURANT", "ACTIVE");
        db.update("INSERT INTO branches(id,tenant_id,code,name,is_active) VALUES (?,?,?,?,true)",
                branch, tenant, "CN01", "Chi nhánh Test");
        db.update("INSERT INTO operational_resources(id,tenant_id,branch_id,code,name,resource_type,capacity,status,version)" +
                  " VALUES (?,?,?,?,?,'TABLE_FNB',4,'AVAILABLE',0)",
                resource, tenant, branch, "B01", "Bàn 01");
        db.update("INSERT INTO catalog_items(id,tenant_id,code,name,category,unit,base_price,item_type,is_active)" +
                  " VALUES (?,?,?,?,?,?,?,'PRODUCT',true)",
                product, tenant, "PH01", "Phở bò đặc biệt", "Main", "bowl", 85000);

        return new Fixture(tenant, branch, resource, product);
    }

    // ─── AC-01: Full happy path ───────────────────────────────────────────────

    /**
     * AC-01 — Chọn bàn → Thêm 2 món → Checkout → Thanh toán CASH → Bàn AVAILABLE.
     *
     * Kiểm tra:
     *  - Đơn tạo với resourceId đúng, trạng thái OPEN.
     *  - Thêm món: totalAmount = unitPrice × qty (snapshot giá).
     *  - Checkout: trạng thái chuyển thành PENDING_PAYMENT.
     *  - Payment: resourceReleased=true, orderStatus=COMPLETED.
     *  - DB: bàn trở về AVAILABLE; payment_records có đúng 1 bản ghi.
     *  - Grain ETL: subtotal = tổng món; time_charge = 0 (đơn F&B không có phiên).
     */
    @Test
    void ac01SelectTableAddItemsCheckoutPayTableReleased() throws Exception {
        Fixture fx = seedFixture();
        String auth = bearerToken(fx.tenant(), fx.branch(), "ROLE_CASHIER");

        // 1. Tạo đơn gắn bàn TABLE_FNB
        String createBody = String.format(
                "{\"branchId\":\"%s\",\"resourceId\":\"%s\",\"customerName\":\"Khách VIP\"}",
                fx.branch(), fx.resource());
        String createdJson = mvc.perform(post("/api/v1/orders")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.resourceId").value(fx.resource().toString()))
                .andExpect(jsonPath("$.totalAmount").value(0))
                .andReturn().getResponse().getContentAsString();

        String orderId = json.readTree(createdJson).get("id").asString();

        // Bàn phải chuyển sang OCCUPIED ngay sau khi tạo đơn
        assertEquals("OCCUPIED",
                db.queryForObject("SELECT status FROM operational_resources WHERE id=?",
                        String.class, fx.resource()),
                "Bàn phải OCCUPIED sau khi tạo đơn");

        // Không cho phép tạo đơn thứ 2 trên cùng bàn (409 Conflict)
        mvc.perform(post("/api/v1/orders")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isConflict());

        // 2. Thêm món lần 1: Phở bò x2 = 170.000
        String addItem1 = String.format(
                "{\"catalogItemId\":\"%s\",\"quantity\":2}", fx.product());
        String afterItem1 = mvc.perform(post("/api/v1/orders/" + orderId + "/items")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(addItem1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAmount").value(170000))
                .andExpect(jsonPath("$.items[0].unitPrice").value(85000))
                .andReturn().getResponse().getContentAsString();

        JsonNode item1Node = json.readTree(afterItem1).get("items").get(0);
        String itemId = item1Node.get("id").asString();
        assertEquals("Phở bò đặc biệt", item1Node.get("itemName").asString(),
                "Snapshot tên sản phẩm phải đúng");

        db.update("UPDATE catalog_items SET base_price=95000 WHERE id=?", fx.product());

        // 3. Cập nhật số lượng lên x3 = 255.000
        mvc.perform(put("/api/v1/orders/" + orderId + "/items/" + itemId)
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"quantity\":3}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAmount").value(255000))
                .andExpect(jsonPath("$.items[0].unitPrice").value(85000));
        String newOrder = json.readTree(mvc.perform(post("/api/v1/orders").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"branchId\":\"" + fx.branch() + "\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asString();
        mvc.perform(post("/api/v1/orders/" + newOrder + "/items").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"catalogItemId\":\"%s\",\"quantity\":1}", fx.product())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].unitPrice").value(95000));
        db.update("UPDATE catalog_items SET base_price=85000 WHERE id=?", fx.product());

        // 4. Thêm món lần 2: Phở bò x1 nữa = 85.000 → tổng 340.000
        mvc.perform(post("/api/v1/orders/" + orderId + "/items")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"catalogItemId\":\"%s\",\"quantity\":1}", fx.product())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAmount").value(340000));

        // Kiểm tra subtotal tách biệt với timeCharge (phải = 0 cho F&B không phiên)
        String orderState = mvc.perform(get("/api/v1/orders/" + orderId)
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode orderNode = json.readTree(orderState);
        assertEquals(340000, orderNode.get("subtotal").asInt(),
                "subtotal phải = tổng giá các món (grain ETL)");
        assertEquals(0, orderNode.get("timeCharge").asInt(),
                "timeCharge phải = 0 cho đơn F&B không có phiên sử dụng");

        // 5. Checkout → PENDING_PAYMENT
        mvc.perform(post("/api/v1/orders/" + orderId + "/checkout")
                        .header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_PAYMENT"));

        // Không được thêm món sau khi đã checkout
        mvc.perform(post("/api/v1/orders/" + orderId + "/items")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(addItem1))
                .andExpect(status().isConflict());

        // 6. Thanh toán CASH với idempotency key
        String payKey = "pay-ac01-" + orderId;
        String payBody = "{\"paymentMethod\":\"CASH\",\"amountPaid\":340000}";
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
                "transactionReference phải có prefix TXN-SIM-");

        // 7. Xác minh bàn đã AVAILABLE
        assertEquals("AVAILABLE",
                db.queryForObject("SELECT status FROM operational_resources WHERE id=?",
                        String.class, fx.resource()),
                "Bàn phải về AVAILABLE sau thanh toán");

        // 8. Xác minh DB: đúng 1 bản ghi payment_records
        int payCount = db.queryForObject(
                "SELECT COUNT(*) FROM payment_records WHERE order_id=?",
                Integer.class, UUID.fromString(orderId));
        assertEquals(1, payCount, "Phải có đúng 1 bản ghi thanh toán");

        // 9. Retry thanh toán cùng key → trả lại cùng paymentId (idempotent)
        String retryResult = mvc.perform(post("/api/v1/orders/" + orderId + "/payments")
                        .header("Authorization", auth)
                        .header("Idempotency-Key", payKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payBody))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(pay.get("paymentId").asString(),
                json.readTree(retryResult).get("paymentId").asString(),
                "Retry với cùng key phải trả lại cùng paymentId");
    }

    // ─── AC-02: Cancelled order không tính doanh thu ─────────────────────────

    /**
     * AC-02 — Đơn bị hủy không được tính vào doanh thu COMPLETED.
     * Dữ liệu nguồn ETL phải có status=CANCELLED để transform bỏ qua.
     */
    @Test
    void ac02CancelledOrderNotCountedInRevenue() throws Exception {
        Fixture fx = seedFixture();
        String auth = bearerToken(fx.tenant(), fx.branch(), "ROLE_CASHIER");
        String manager = bearerToken(fx.tenant(), fx.branch(), "ROLE_BRANCH_MANAGER");
        Fixture other = seedFixture();
        String otherManager = bearerToken(other.tenant(), other.branch(), "ROLE_BRANCH_MANAGER");

        // Tạo đơn tại bàn và thêm món
        String createdJson = mvc.perform(post("/api/v1/orders")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"branchId\":\"%s\",\"resourceId\":\"%s\"}", fx.branch(), fx.resource())))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String orderId = json.readTree(createdJson).get("id").asString();

        mvc.perform(post("/api/v1/orders/" + orderId + "/items")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"catalogItemId\":\"%s\",\"quantity\":1}", fx.product())))
                .andExpect(status().isOk());

        String cancel = "/api/v1/orders/" + orderId + "/cancel";
        String reason = "{\"reason\":\"Khách đổi ý\"}";
        mvc.perform(get("/api/v1/orders/" + orderId).header("Authorization", otherManager)).andExpect(status().isNotFound());
        mvc.perform(post(cancel).header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(reason))
                .andExpect(status().isForbidden());
        mvc.perform(post(cancel).header("Authorization", otherManager).contentType(MediaType.APPLICATION_JSON).content(reason))
                .andExpect(status().isNotFound());
        mvc.perform(post(cancel).header("Authorization", manager).contentType(MediaType.APPLICATION_JSON).content(reason))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        mvc.perform(post(cancel).header("Authorization", manager).contentType(MediaType.APPLICATION_JSON).content(reason))
                .andExpect(status().isConflict());
        assertEquals("Khách đổi ý", db.queryForObject("SELECT cancel_reason FROM orders WHERE id=?", String.class, UUID.fromString(orderId)));
        assertEquals("AVAILABLE", db.queryForObject("SELECT status FROM operational_resources WHERE id=?", String.class, fx.resource()));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM payment_records WHERE order_id=?", Integer.class, UUID.fromString(orderId)));

        // Xác minh DB: status = CANCELLED
        String dbStatus = db.queryForObject(
                "SELECT status FROM orders WHERE id=?",
                String.class, UUID.fromString(orderId));
        assertEquals("CANCELLED", dbStatus,
                "Đơn hủy phải có status=CANCELLED trong DB (ETL transform sẽ bỏ qua)");
    }

    // ─── AC-03: Grain ETL — subtotal và time_charge tách bạch ───────────────

    /**
     * AC-03 — Xác minh cấu trúc grain dữ liệu nguồn cho ETL pipeline.
     * Đơn F&B: subtotal = tổng items, time_charge = 0.
     * Grain cần thiết: tenant_id, branch_id, status, subtotal, time_charge có đầy đủ.
     */
    @Test
    void ac03EtlGrainDataStructureSubtotalAndTimeChargePresent() throws Exception {
        Fixture fx = seedFixture();
        String auth = bearerToken(fx.tenant(), fx.branch(), "ROLE_CASHIER");

        // Tạo và hoàn thành một đơn
        String createdJson = mvc.perform(post("/api/v1/orders")
                        .header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"branchId\":\"%s\"}", fx.branch())))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String orderId = json.readTree(createdJson).get("id").asString();

        // Thêm 2 loại số lượng khác nhau
        mvc.perform(post("/api/v1/orders/" + orderId + "/items")
                        .header("Authorization", auth).contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"catalogItemId\":\"%s\",\"quantity\":2}", fx.product())))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/orders/" + orderId + "/checkout")
                .header("Authorization", auth)).andExpect(status().isOk());

        mvc.perform(post("/api/v1/orders/" + orderId + "/payments")
                        .header("Authorization", auth)
                        .header("Idempotency-Key", "ac03-key-" + orderId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentMethod\":\"TRANSFER\",\"amountPaid\":170000}"))
                .andExpect(status().isOk());

        // Kiểm tra các cột grain ETL trong DB
        var row = db.queryForMap("SELECT subtotal, time_charge, tax_amount, discount_amount, total_amount, status FROM orders WHERE id=?",
                UUID.fromString(orderId));

        assertEquals("COMPLETED", row.get("status"), "status phải COMPLETED");

        // subtotal = 85000 × 2 = 170000
        java.math.BigDecimal subtotal = (java.math.BigDecimal) row.get("subtotal");
        assertEquals(0, subtotal.compareTo(new java.math.BigDecimal("170000.00")),
                "subtotal phải = 170000 (grain fact_product_sales_daily)");

        // time_charge = 0 cho F&B không có phiên
        java.math.BigDecimal timeCharge = (java.math.BigDecimal) row.get("time_charge");
        assertEquals(0, timeCharge.compareTo(java.math.BigDecimal.ZERO),
                "time_charge phải = 0 (phân biệt doanh thu món và cước giờ)");

        // total_amount = subtotal + time_charge + tax - discount = 170000
        java.math.BigDecimal total = (java.math.BigDecimal) row.get("total_amount");
        assertEquals(0, total.compareTo(new java.math.BigDecimal("170000.00")),
                "total_amount phải = 170000");

        // order_items phải có bản ghi với unit_price_snapshot = 85000 (snapshot tại thời điểm bán)
        var items = db.queryForList(
                "SELECT catalog_item_id, unit_price_snapshot, quantity, total_price FROM order_items WHERE order_id=?",
                UUID.fromString(orderId));
        assertEquals(1, items.size(), "Phải có đúng 1 dòng order_items (grain fact_product_sales_daily)");
        assertEquals(fx.product(), items.get(0).get("catalog_item_id"),
                "catalog_item_id phải khớp (khoá nối cho dim_catalog_item)");
        assertEquals(0, ((java.math.BigDecimal) items.get(0).get("unit_price_snapshot"))
                .compareTo(new java.math.BigDecimal("85000.00")),
                "unit_price_snapshot phải = 85000 (giá chốt tại thời điểm bán)");
    }
}

