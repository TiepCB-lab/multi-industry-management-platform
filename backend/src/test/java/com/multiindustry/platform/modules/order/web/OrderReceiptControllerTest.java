package com.multiindustry.platform.modules.order.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.multiindustry.platform.common.SecurityTestFixtures;
import com.multiindustry.platform.common.exception.GlobalExceptionHandler;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.security.AuthenticatedSessionService;
import com.multiindustry.platform.common.security.JwtAuthenticationEntryPoint;
import com.multiindustry.platform.common.security.JwtAuthenticationFilter;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.common.security.SecurityConfig;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.service.OrderReceiptService;
import com.multiindustry.platform.modules.order.service.OrderReceiptService.ReceiptData;
import com.multiindustry.platform.modules.order.service.OrderReceiptService.ReceiptLineItem;
import com.multiindustry.platform.modules.order.service.OrderReceiptService.ReceiptPaymentItem;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(controllers = OrderReceiptController.class)
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        JwtAuthenticationEntryPoint.class,
        JwtTokenProvider.class,
        GlobalExceptionHandler.class
})
class OrderReceiptControllerTest {

    @MockitoBean
    private AuthenticatedSessionService sessions;

    @MockitoBean
    private OrderReceiptService receiptService;

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @BeforeEach
    void mockUsers() {
        SecurityTestFixtures.mockCurrentUser(sessions);
    }

    private String token(UUID tenantId, UUID branchId, String username, String role) {
        User user = User.builder()
                .tenantId(tenantId)
                .username(username)
                .fullName("Test User")
                .status("ACTIVE")
                .roles(Set.of(role))
                .branchIds(Set.of(branchId))
                .build();
        user.setId(UUID.randomUUID());
        return "Bearer " + tokens.generateToken(user);
    }

    @Test
    void returnsReceiptJsonForAuthorizedUser() throws Exception {
        UUID tenantId = UUID.randomUUID();
        UUID branchId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        String authHeader = token(tenantId, branchId, "cashier", "ROLE_CASHIER");
        OffsetDateTime now = OffsetDateTime.of(2026, 12, 7, 12, 0, 0, 0, ZoneOffset.UTC);
        ReceiptData data = new ReceiptData(
                "HD-ORD-100",
                "OFFICIAL",
                now,
                orderId,
                "ORD-100",
                OrderStatus.COMPLETED,
                "Quán Cà Phê Xanh",
                "FNB_RESTAURANT",
                "Chi nhánh 1",
                "45 Lê Lợi",
                "0909999888",
                "Bàn 05",
                List.of(new ReceiptLineItem(UUID.randomUUID(), "Trà đào", new BigDecimal("35000"), 2, new BigDecimal("70000"))),
                List.of(),
                new BigDecimal("70000"),
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                new BigDecimal("70000"),
                new BigDecimal("70000"),
                BigDecimal.ZERO,
                new ReceiptPaymentItem(UUID.randomUUID(), "CASH", "SUCCESS", new BigDecimal("70000"), "TXN-100", now, "cashier"),
                "staff",
                now,
                now
        );
        when(receiptService.buildReceipt(any(), eq(orderId))).thenReturn(data);

        mvc.perform(get("/api/v1/orders/{id}/receipt", orderId).header("Authorization", authHeader))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.receiptNumber").value("HD-ORD-100"))
                .andExpect(jsonPath("$.receiptType").value("OFFICIAL"))
                .andExpect(jsonPath("$.businessName").value("Quán Cà Phê Xanh"))
                .andExpect(jsonPath("$.payment.paymentMethod").value("CASH"));
    }

    @Test
    void returnsUnprocessableWhenOrderNotPrintable() throws Exception {
        UUID tenantId = UUID.randomUUID();
        UUID branchId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        String authHeader = token(tenantId, branchId, "owner", "ROLE_BUSINESS_OWNER");
        when(receiptService.buildReceipt(any(), eq(orderId)))
                .thenThrow(new IllegalStateTransitionException("Không thể xuất hóa đơn"));

        mvc.perform(get("/api/v1/orders/{id}/receipt", orderId).header("Authorization", authHeader))
                .andExpect(status().isConflict());
    }

    @Test
    void requiresAuthentication() throws Exception {
        mvc.perform(get("/api/v1/orders/{id}/receipt", UUID.randomUUID()))
                .andExpect(status().isUnauthorized());
    }
}
