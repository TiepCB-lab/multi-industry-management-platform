package com.multiindustry.platform.modules.order.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderItem;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.order.service.OrderReceiptService.ReceiptData;
import com.multiindustry.platform.modules.payment.domain.PaymentMethod;
import com.multiindustry.platform.modules.payment.domain.PaymentRecord;
import com.multiindustry.platform.modules.payment.domain.PaymentStatus;
import com.multiindustry.platform.modules.payment.repository.PaymentRecordRepository;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.repository.SessionRepository;
import com.multiindustry.platform.modules.tenant.domain.Branch;
import com.multiindustry.platform.modules.tenant.domain.IndustryType;
import com.multiindustry.platform.modules.tenant.domain.Tenant;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import com.multiindustry.platform.modules.tenant.repository.TenantRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrderReceiptServiceTest {

    private final OrderRepository orderRepository = mock(OrderRepository.class);
    private final SessionRepository sessionRepository = mock(SessionRepository.class);
    private final PaymentRecordRepository paymentRecordRepository = mock(PaymentRecordRepository.class);
    private final OperationalResourceRepository resourceRepository = mock(OperationalResourceRepository.class);
    private final TenantRepository tenantRepository = mock(TenantRepository.class);
    private final BranchRepository branchRepository = mock(BranchRepository.class);

    private final OrderReceiptService service = new OrderReceiptService(
            orderRepository,
            sessionRepository,
            paymentRecordRepository,
            resourceRepository,
            tenantRepository,
            branchRepository
    );

    private final UUID tenantId = UUID.randomUUID();
    private final UUID branchId = UUID.randomUUID();
    private final UUID orderId = UUID.randomUUID();
    private final UUID table1Id = UUID.randomUUID();
    private final UUID table2Id = UUID.randomUUID();
    private final TenantContext context = new TenantContext(
            tenantId,
            List.of(branchId),
            branchId,
            UUID.randomUUID(),
            "cashier1",
            List.of("ROLE_CASHIER")
    );

    @BeforeEach
    void setupTenantAndBranch() {
        Tenant tenant = new Tenant();
        tenant.setName("CLB Bi-a Sao Mai");
        tenant.setIndustryType(IndustryType.ENTERTAINMENT_BILLIARDS);
        when(tenantRepository.findById(tenantId)).thenReturn(Optional.of(tenant));

        Branch branch = new Branch();
        branch.setTenantId(tenantId);
        branch.setName("Chi nhánh Quận 1");
        branch.setAddress("123 Nguyễn Huệ, Q1");
        branch.setPhone("0901234567");
        when(branchRepository.findByIdAndTenantId(branchId, tenantId)).thenReturn(Optional.of(branch));
    }

    @Test
    void buildsOfficialReceiptWithTransferredSessionsAndPayment() {
        Order order = new Order(tenantId, branchId, "ORD-2026-001");
        order.setId(orderId);
        order.setResourceId(table2Id);
        order.setStatus(OrderStatus.COMPLETED);
        order.setSubtotal(new BigDecimal("50000.00"));
        order.setTimeCharge(new BigDecimal("105000.00"));
        order.setTaxAmount(BigDecimal.ZERO);
        order.setDiscountAmount(BigDecimal.ZERO);
        order.setTotalAmount(new BigDecimal("155000.00"));
        order.setCreatedBy("staff1");

        OrderItem item = new OrderItem();
        item.setId(UUID.randomUUID());
        item.setItemNameSnapshot("Nước suối");
        item.setUnitPriceSnapshot(new BigDecimal("25000.00"));
        item.setQuantity(2);
        item.setTotalPrice(new BigDecimal("50000.00"));
        order.setItems(List.of(item));

        Session seg1 = new Session();
        seg1.setId(UUID.randomUUID());
        seg1.setResourceId(table1Id);
        seg1.setStartTime(OffsetDateTime.of(2026, 12, 7, 10, 0, 0, 0, ZoneOffset.UTC));
        seg1.setEndTime(OffsetDateTime.of(2026, 12, 7, 10, 30, 0, 0, ZoneOffset.UTC));
        seg1.setDurationMinutes(30);
        seg1.setTimeCharge(new BigDecimal("45000.00"));

        Session seg2 = new Session();
        seg2.setId(UUID.randomUUID());
        seg2.setResourceId(table2Id);
        seg2.setStartTime(OffsetDateTime.of(2026, 12, 7, 10, 30, 0, 0, ZoneOffset.UTC));
        seg2.setEndTime(OffsetDateTime.of(2026, 12, 7, 11, 30, 0, 0, ZoneOffset.UTC));
        seg2.setDurationMinutes(60);
        seg2.setTimeCharge(new BigDecimal("60000.00"));

        OperationalResource table1 = new OperationalResource(tenantId, branchId, "B01", "Bàn 01", ResourceType.TABLE_BILLIARDS);
        OperationalResource table2 = new OperationalResource(tenantId, branchId, "VIP02", "Bàn VIP 02", ResourceType.TABLE_BILLIARDS);

        PaymentRecord payment = new PaymentRecord();
        payment.setId(UUID.randomUUID());
        payment.setTenantId(tenantId);
        payment.setOrderId(orderId);
        payment.setPaymentMethod(PaymentMethod.TRANSFER);
        payment.setPaymentStatus(PaymentStatus.SUCCESS);
        payment.setAmountPaid(new BigDecimal("155000.00"));
        payment.setTransactionReference("TXN-001");
        payment.setRecordedBy("cashier1");

        when(orderRepository.findByIdAndTenantId(orderId, tenantId)).thenReturn(Optional.of(order));
        when(sessionRepository.findByTenantIdAndOrderIdOrderByStartTimeAsc(tenantId, orderId)).thenReturn(List.of(seg1, seg2));
        when(resourceRepository.findByIdAndTenantId(table1Id, tenantId)).thenReturn(Optional.of(table1));
        when(resourceRepository.findByIdAndTenantId(table2Id, tenantId)).thenReturn(Optional.of(table2));
        when(paymentRecordRepository.findByOrderId(orderId)).thenReturn(Optional.of(payment));

        ReceiptData receipt = service.buildReceipt(context, orderId);

        assertEquals("HD-ORD-2026-001", receipt.receiptNumber());
        assertEquals("OFFICIAL", receipt.receiptType());
        assertEquals("CLB Bi-a Sao Mai", receipt.businessName());
        assertEquals("Chi nhánh Quận 1", receipt.branchName());
        assertEquals("Bàn VIP 02", receipt.resourceName());
        assertEquals(2, receipt.sessions().size());
        assertEquals("Bàn 01", receipt.sessions().get(0).resourceName());
        assertEquals("Bàn VIP 02", receipt.sessions().get(1).resourceName());
        assertEquals(1, receipt.items().size());
        assertNotNull(receipt.payment());
        assertEquals("TRANSFER", receipt.payment().paymentMethod());
        assertEquals(new BigDecimal("155000.00"), receipt.payableAmount());
    }

    @Test
    void buildsProvisionalReceiptForPendingPaymentOrder() {
        Order order = new Order(tenantId, branchId, "ORD-2026-002");
        order.setId(orderId);
        order.setStatus(OrderStatus.PENDING_PAYMENT);
        order.setSubtotal(new BigDecimal("10000.17"));
        order.setTotalAmount(new BigDecimal("10000.17"));

        when(orderRepository.findByIdAndTenantId(orderId, tenantId)).thenReturn(Optional.of(order));
        when(sessionRepository.findByTenantIdAndOrderIdOrderByStartTimeAsc(tenantId, orderId)).thenReturn(List.of());
        when(paymentRecordRepository.findByOrderId(orderId)).thenReturn(Optional.empty());

        ReceiptData receipt = service.buildReceipt(context, orderId);

        assertEquals("TT-ORD-2026-002", receipt.receiptNumber());
        assertEquals("PROVISIONAL", receipt.receiptType());
        assertNull(receipt.payment());
        assertEquals(new BigDecimal("10001"), receipt.payableAmount());
        assertEquals(new BigDecimal("0.83"), receipt.roundingAdjustment());
    }

    @Test
    void rejectsOpenAndCancelledOrders() {
        Order openOrder = new Order(tenantId, branchId, "ORD-OPEN");
        openOrder.setId(orderId);
        openOrder.setStatus(OrderStatus.OPEN);
        when(orderRepository.findByIdAndTenantId(orderId, tenantId)).thenReturn(Optional.of(openOrder));

        assertThrows(IllegalStateTransitionException.class, () -> service.buildReceipt(context, orderId));
    }

    @Test
    void rejectsUnauthorizedBranchWithNotFound() {
        UUID otherBranch = UUID.randomUUID();
        Order order = new Order(tenantId, otherBranch, "ORD-OTHER");
        order.setId(orderId);
        order.setStatus(OrderStatus.COMPLETED);
        when(orderRepository.findByIdAndTenantId(orderId, tenantId)).thenReturn(Optional.of(order));

        assertThrows(ResourceNotFoundException.class, () -> service.buildReceipt(context, orderId));
    }
}
