package com.multiindustry.platform.modules.payment;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.configuration.validator.ConfigurationValidator;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.payment.domain.PaymentMethod;
import com.multiindustry.platform.modules.payment.domain.PaymentRecord;
import com.multiindustry.platform.modules.payment.repository.PaymentRecordRepository;
import com.multiindustry.platform.modules.payment.service.PaymentService;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class PaymentServiceTest {
    private final OrderRepository orders = mock(OrderRepository.class);
    private final PaymentRecordRepository payments = mock(PaymentRecordRepository.class);
    private final OperationalResourceRepository resources = mock(OperationalResourceRepository.class);
    private final PaymentService service = new PaymentService(payments, orders, resources, new ConfigurationValidator());
    private final UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), orderId = UUID.randomUUID();
    private final TenantContext context = new TenantContext(tenant, List.of(branch), branch, UUID.randomUUID(), "cashier", List.of());
    private final BigDecimal amount = new BigDecimal("25000.00");
    private Order order;

    @BeforeEach
    void setup() {
        order = new Order(tenant, branch, "ORD");
        order.setId(orderId);
        order.setStatus(OrderStatus.PENDING_PAYMENT);
        order.setTotalAmount(amount);
        when(orders.findByIdAndTenantIdForUpdate(orderId, tenant)).thenReturn(Optional.of(order));
        when(payments.saveAndFlush(any(PaymentRecord.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void successfulPaymentAndMatchingRetryReturnSameRecord() {
        var result = service.processPayment(context, orderId, "key", PaymentMethod.CASH, amount);
        assertEquals(OrderStatus.COMPLETED, order.getStatus());
        assertFalse(result.resourceReleased());
        when(payments.findByTenantIdAndIdempotencyKey(tenant, "key")).thenReturn(Optional.of(result.payment()));
        assertSame(result.payment(), service.processPayment(context, orderId, "key", PaymentMethod.CASH, amount).payment());
        verify(payments, times(1)).saveAndFlush(any(PaymentRecord.class));
        assertThrows(IllegalStateTransitionException.class, () -> service.processPayment(context, orderId, "key", PaymentMethod.CARD, amount));
    }

    @Test
    void rejectsInvalidStateAmountAndBranch() {
        order.setStatus(OrderStatus.OPEN);
        assertThrows(IllegalStateTransitionException.class, () -> service.processPayment(context, orderId, "key", PaymentMethod.CASH, amount));
        order.setStatus(OrderStatus.PENDING_PAYMENT);
        BigDecimal wrongAmount = BigDecimal.ONE;
        assertThrows(BusinessRuleException.class, () -> service.processPayment(context, orderId, "key", PaymentMethod.CASH, wrongAmount));
        order.setBranchId(UUID.randomUUID());
        assertThrows(ResourceNotFoundException.class, () -> service.processPayment(context, orderId, "key", PaymentMethod.CASH, amount));
        verify(payments, never()).saveAndFlush(any());
    }
}
