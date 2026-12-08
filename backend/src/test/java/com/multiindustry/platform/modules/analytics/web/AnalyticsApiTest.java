package com.multiindustry.platform.modules.analytics.web;

import com.multiindustry.platform.common.exception.GlobalExceptionHandler;
import com.multiindustry.platform.common.security.JwtAuthenticationEntryPoint;
import com.multiindustry.platform.common.security.JwtAuthenticationFilter;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.common.security.SecurityConfig;
import com.multiindustry.platform.modules.analytics.service.AnalyticsService;
import com.multiindustry.platform.modules.identity.domain.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AnalyticsController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtAuthenticationEntryPoint.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class AnalyticsApiTest {

    @MockitoBean com.multiindustry.platform.common.security.AuthenticatedSessionService sessions;
    @org.junit.jupiter.api.BeforeEach void currentUsers() { com.multiindustry.platform.common.SecurityTestFixtures.mockCurrentUser(sessions); }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private AnalyticsService analyticsService;

    private final UUID tenantId = UUID.randomUUID();
    private final UUID branchId = UUID.randomUUID();
    private final UUID otherBranchId = UUID.randomUUID();

    private String token(String role) {
        User user = User.builder()
                .tenantId(tenantId)
                .username("test_analyst")
                .fullName("Test Analyst")
                .status("ACTIVE")
                .roles(Set.of(role))
                .branchIds(Set.of(branchId))
                .build();
        user.setId(UUID.randomUUID());
        return "Bearer " + tokens.generateToken(user);
    }

    @Test
    @DisplayName("Chủ doanh nghiệp và Quản lý chi nhánh có thể xem báo cáo doanh thu theo ngày")
    void dailyRevenue_authorized() throws Exception {
        LocalDate date = LocalDate.of(2026, 11, 15);
        AnalyticsService.DailyRevenue daily = new AnalyticsService.DailyRevenue(
                date,
                new BigDecimal("500000.00"),
                new BigDecimal("350000.00"),
                new BigDecimal("150000.00"),
                10L,
                1L,
                new BigDecimal("50000.00")
        );
        when(analyticsService.getDailyRevenueReport(tenantId, branchId, date, date))
                .thenReturn(List.of(daily));

        mvc.perform(get("/api/v1/analytics/revenue/daily")
                        .param("branchId", branchId.toString())
                        .param("startDate", "2026-11-15")
                        .param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_BRANCH_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].date").value("2026-11-15"))
                .andExpect(jsonPath("$[0].totalRevenue").value(500000.00))
                .andExpect(jsonPath("$[0].productRevenue").value(350000.00))
                .andExpect(jsonPath("$[0].timeServiceRevenue").value(150000.00))
                .andExpect(jsonPath("$[0].completedOrdersCount").value(10))
                .andExpect(jsonPath("$[0].cancelledOrdersCount").value(1))
                .andExpect(jsonPath("$[0].averageOrderValue").value(50000.00));
    }

    @Test
    @DisplayName("Nhân viên thu ngân hoặc phục vụ bị từ chối truy cập báo cáo phân tích (403 Forbidden)")
    void dailyRevenue_forbiddenForStaffAndCashier() throws Exception {
        mvc.perform(get("/api/v1/analytics/revenue/daily")
                        .param("branchId", branchId.toString())
                        .param("startDate", "2026-11-15")
                        .param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_CASHIER")))
                .andExpect(status().isForbidden());

        mvc.perform(get("/api/v1/analytics/revenue/daily")
                        .param("branchId", branchId.toString())
                        .param("startDate", "2026-11-15")
                        .param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_STAFF")))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Yêu cầu không có JWT bị từ chối với mã 401 Unauthorized")
    void dailyRevenue_unauthorized() throws Exception {
        mvc.perform(get("/api/v1/analytics/revenue/daily")
                        .param("branchId", branchId.toString())
                        .param("startDate", "2026-11-15")
                        .param("endDate", "2026-11-15"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Truy cập chi nhánh nằm ngoài phạm vi gán bị từ chối 404 (ADR-007)")
    void dailyRevenue_inaccessibleBranchDenied() throws Exception {
        mvc.perform(get("/api/v1/analytics/revenue/daily")
                        .param("branchId", otherBranchId.toString())
                        .param("startDate", "2026-11-15")
                        .param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER")))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Khoảng ngày không hợp lệ (startDate > endDate) trả về lỗi 400 Bad Request")
    void dailyRevenue_invalidDateRange() throws Exception {
        mvc.perform(get("/api/v1/analytics/revenue/daily")
                        .param("branchId", branchId.toString())
                        .param("startDate", "2026-11-20")
                        .param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_BRANCH_MANAGER")))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Báo cáo hiệu suất khai thác tài nguyên trả về tỷ lệ phần trăm và số phiên")
    void resourceUtilization_authorized() throws Exception {
        LocalDate start = LocalDate.of(2026, 11, 10);
        LocalDate end = LocalDate.of(2026, 11, 15);
        UUID resId = UUID.randomUUID();
        AnalyticsService.ResourceUtilization util = new AnalyticsService.ResourceUtilization(
                resId,
                "Bàn Bida 01",
                "BILLIARDS_TABLE",
                new BigDecimal("96.00"),
                new BigDecimal("48.50"),
                new BigDecimal("50.52"),
                12L
        );
        when(analyticsService.getResourceUtilizationReport(tenantId, branchId, start, end))
                .thenReturn(List.of(util));

        mvc.perform(get("/api/v1/analytics/resources/utilization")
                        .param("branchId", branchId.toString())
                        .param("startDate", "2026-11-10")
                        .param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].resourceName").value("Bàn Bida 01"))
                .andExpect(jsonPath("$[0].resourceType").value("BILLIARDS_TABLE"))
                .andExpect(jsonPath("$[0].totalAvailableHours").value(96.00))
                .andExpect(jsonPath("$[0].totalOccupiedHours").value(48.50))
                .andExpect(jsonPath("$[0].occupancyRatePercentage").value(50.52))
                .andExpect(jsonPath("$[0].sessionCount").value(12));
    }

    @Test
    @DisplayName("Báo cáo top sản phẩm bán chạy trả về đúng giới hạn limit và doanh thu")
    void topProducts_authorized() throws Exception {
        LocalDate start = LocalDate.of(2026, 11, 10);
        LocalDate end = LocalDate.of(2026, 11, 15);
        UUID prodId = UUID.randomUUID();
        AnalyticsService.TopProductSales topItem = new AnalyticsService.TopProductSales(
                prodId,
                "Bò Húc",
                "DRINK-01",
                45L,
                new BigDecimal("900000.00")
        );
        when(analyticsService.getTopProductsReport(tenantId, branchId, start, end, 5))
                .thenReturn(List.of(topItem));

        mvc.perform(get("/api/v1/analytics/products/top")
                        .param("branchId", branchId.toString())
                        .param("startDate", "2026-11-10")
                        .param("endDate", "2026-11-15")
                        .param("limit", "5")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].productName").value("Bò Húc"))
                .andExpect(jsonPath("$[0].productCode").value("DRINK-01"))
                .andExpect(jsonPath("$[0].quantitySold").value(45))
                .andExpect(jsonPath("$[0].totalRevenue").value(900000.00));
    }

    @Test
    @DisplayName("Lấy thông tin mẻ ETL mới nhất trả về thông tin batch từ Data Mart")
    void latestBatch_present() throws Exception {
        UUID batchId = UUID.randomUUID();
        OffsetDateTime now = OffsetDateTime.of(2026, 11, 18, 10, 0, 0, 0, ZoneOffset.UTC);
        AnalyticsService.LatestBatchInfo batch = new AnalyticsService.LatestBatchInfo(
                batchId,
                now.minusMinutes(5),
                now,
                "SUCCESS",
                now,
                150,
                150,
                null
        );
        when(analyticsService.getLatestBatchInfo()).thenReturn(Optional.of(batch));

        mvc.perform(get("/api/v1/analytics/batch/latest")
                        .header("Authorization", token("ROLE_BRANCH_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.batchId").value(batchId.toString()))
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.recordsExtracted").value(150))
                .andExpect(jsonPath("$.recordsLoaded").value(150));
    }

    @Test
    @DisplayName("Khi chưa có mẻ ETL nào chạy, endpoint /batch/latest trả về 204 No Content")
    void latestBatch_empty() throws Exception {
        when(analyticsService.getLatestBatchInfo()).thenReturn(Optional.empty());

        mvc.perform(get("/api/v1/analytics/batch/latest")
                        .header("Authorization", token("ROLE_BRANCH_MANAGER")))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("So sánh doanh thu các chi nhánh trong tenant trả về danh sách tổng hợp")
    void branchesSummary_authorized() throws Exception {
        LocalDate start = LocalDate.of(2026, 11, 10);
        LocalDate end = LocalDate.of(2026, 11, 15);
        AnalyticsService.BranchRevenueSummary branch1 = new AnalyticsService.BranchRevenueSummary(
                branchId,
                "Chi nhánh Quận 1",
                new BigDecimal("15000000.00"),
                120L
        );
        when(analyticsService.getBranchesSummary(tenantId, start, end))
                .thenReturn(List.of(branch1));

        mvc.perform(get("/api/v1/analytics/branches/summary")
                        .param("startDate", "2026-11-10")
                        .param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].branchName").value("Chi nhánh Quận 1"))
                .andExpect(jsonPath("$[0].totalRevenue").value(15000000.00))
                .andExpect(jsonPath("$[0].completedOrdersCount").value(120));
    }

    @Test
    void branchesSummary_excludesBranchesOutsideTokenScope() throws Exception {
        UUID otherBranch = UUID.randomUUID();
        LocalDate start = LocalDate.of(2026, 11, 10);
        LocalDate end = LocalDate.of(2026, 11, 15);
        when(analyticsService.getBranchesSummary(tenantId, start, end)).thenReturn(List.of(
                new AnalyticsService.BranchRevenueSummary(branchId, "Allowed", BigDecimal.ONE, 1),
                new AnalyticsService.BranchRevenueSummary(otherBranch, "Private", BigDecimal.TEN, 10)));
        mvc.perform(get("/api/v1/analytics/branches/summary")
                        .param("startDate", start.toString()).param("endDate", end.toString())
                        .header("Authorization", token("ROLE_BRANCH_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].branchId").value(branchId.toString()));
    }

    @Test
    @DisplayName("Chủ doanh nghiệp và Quản lý xem được đối soát doanh thu theo hình thức thanh toán")
    void paymentMethodRevenue_authorized() throws Exception {
        LocalDate date = LocalDate.of(2026, 11, 15);
        AnalyticsService.PaymentMethodDailyRevenue row = new AnalyticsService.PaymentMethodDailyRevenue(
                date,
                new BigDecimal("200000.00"), 4L,
                new BigDecimal("350000.00"), 3L,
                new BigDecimal("150000.00"), 2L,
                new BigDecimal("700000.00"), 9L
        );
        when(analyticsService.getDailyPaymentMethodRevenue(tenantId, branchId, date, date))
                .thenReturn(List.of(row));

        mvc.perform(get("/api/v1/analytics/revenue/payment-methods")
                        .param("branchId", branchId.toString())
                        .param("startDate", "2026-11-15")
                        .param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_BRANCH_MANAGER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].cashRevenue").value(200000.00))
                .andExpect(jsonPath("$[0].cashCount").value(4))
                .andExpect(jsonPath("$[0].transferRevenue").value(350000.00))
                .andExpect(jsonPath("$[0].transferCount").value(3))
                .andExpect(jsonPath("$[0].cardRevenue").value(150000.00))
                .andExpect(jsonPath("$[0].cardCount").value(2))
                .andExpect(jsonPath("$[0].totalRevenue").value(700000.00))
                .andExpect(jsonPath("$[0].totalCount").value(9));
    }

    @Test
    @DisplayName("Đối soát theo hình thức thanh toán chặn nhân viên, sai chi nhánh và sai khoảng ngày")
    void paymentMethodRevenue_enforcesSecurityAndValidation() throws Exception {
        String url = "/api/v1/analytics/revenue/payment-methods";
        mvc.perform(get(url).param("branchId", branchId.toString())
                        .param("startDate", "2026-11-15").param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_CASHIER")))
                .andExpect(status().isForbidden());
        mvc.perform(get(url).param("branchId", otherBranchId.toString())
                        .param("startDate", "2026-11-15").param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER")))
                .andExpect(status().isNotFound());
        mvc.perform(get(url).param("branchId", branchId.toString())
                        .param("startDate", "2026-11-20").param("endDate", "2026-11-15")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER")))
                .andExpect(status().isBadRequest());
    }
}
