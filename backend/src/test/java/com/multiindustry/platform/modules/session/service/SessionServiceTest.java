package com.multiindustry.platform.modules.session.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.util.ClockProvider;
import com.multiindustry.platform.modules.configuration.domain.*;
import com.multiindustry.platform.modules.configuration.repository.PricingPolicyRepository;
import com.multiindustry.platform.modules.configuration.repository.TenantConfigurationRepository;
import com.multiindustry.platform.modules.configuration.validator.ConfigurationValidator;
import com.multiindustry.platform.modules.configuration.strategy.TimeBasedPricingStrategy;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.order.service.OrderService;
import com.multiindustry.platform.modules.resource.domain.*;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.resource.service.IndustryResourcePolicy;
import com.multiindustry.platform.modules.session.domain.*;
import com.multiindustry.platform.modules.session.repository.SessionRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class SessionServiceTest {
    private final SessionRepository sessions = mock(SessionRepository.class);
    private final OperationalResourceRepository resources = mock(OperationalResourceRepository.class);
    private final OrderService orders = mock(OrderService.class);
    private final OrderRepository orderRepository = mock(OrderRepository.class);
    private final PricingPolicyRepository policies = mock(PricingPolicyRepository.class);
    private final ClockProvider clock = mock(ClockProvider.class);
    private final TenantConfigurationRepository configurations = mock(TenantConfigurationRepository.class);
    private final SessionService service = new SessionService(sessions, resources, orders, orderRepository, policies,
            new TimeBasedPricingStrategy(), clock, configurations, new ConfigurationValidator(), mock(IndustryResourcePolicy.class), mock(com.multiindustry.platform.modules.tenant.service.TenantService.class));
    private final UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), resourceId = UUID.randomUUID();
    private final TenantContext context = new TenantContext(tenant, List.of(branch), branch, UUID.randomUUID(), "staff", List.of());
    private final OffsetDateTime now = OffsetDateTime.of(2026, 1, 1, 12, 0, 0, 0, ZoneOffset.UTC);
    private OperationalResource resource;

    @BeforeEach
    void setUp() {
        resource = new OperationalResource(tenant, branch, "BIA-01", "Bàn", ResourceType.TABLE_BILLIARDS);
        resource.setId(resourceId);
        lenient().when(clock.now()).thenReturn(now);
    }

    @Test
    void testStartSession_Success() {
        UUID policyId = UUID.randomUUID(), sessionId = UUID.randomUUID(), orderId = UUID.randomUUID();
        resource.setPricingPolicyId(policyId);
        PricingPolicy policy = new PricingPolicy(tenant, "Giá", PricingStrategyType.TIME_BASED, new BigDecimal("60000.00"));
        policy.setId(policyId);
        when(resources.findByIdAndTenantIdForUpdate(resourceId, tenant)).thenReturn(Optional.of(resource));
        when(policies.findByIdAndTenantId(policyId, tenant)).thenReturn(Optional.of(policy));
        when(sessions.saveAndFlush(any())).thenAnswer(inv -> { Session s = inv.getArgument(0); s.setId(sessionId); return s; });
        when(sessions.save(any())).thenAnswer(inv -> inv.getArgument(0));
        Order order = new Order(tenant, branch, "ORD"); order.setId(orderId);
        when(orders.createOrder(tenant, branch, resourceId, sessionId, null)).thenReturn(order);
        Session result = service.startSession(resourceId, policyId, context, branch);
        assertEquals(orderId, result.getOrderId());
        assertEquals(now, result.getStartTime());
        assertEquals(ResourceStatus.OCCUPIED, resource.getStatus());
    }

    @Test
    void testStartSession_ResourceNotAvailable_ThrowsException() {
        resource.occupy(UUID.randomUUID());
        UUID policyId = UUID.randomUUID();
        when(resources.findByIdAndTenantIdForUpdate(resourceId, tenant)).thenReturn(Optional.of(resource));
        assertThrows(IllegalStateTransitionException.class, () -> service.startSession(resourceId, policyId, context, branch));
        verify(sessions, never()).saveAndFlush(any());
    }

    private Session activeSession(UUID id, UUID orderId) {
        Session s = new Session(); s.setId(id); s.setTenantId(tenant); s.setBranchId(branch);
        s.setResourceId(resourceId); s.setOrderId(orderId); s.setStartTime(now.minusMinutes(61));
        s.setPricingSnapshot("{\"ratePerUnit\":60000,\"unitMinutes\":60,\"minimumMinutes\":15,\"roundingMode\":\"CEILING\"}");
        return s;
    }

    @Test
    void testEndSession_Success() {
        UUID sessionId = UUID.randomUUID(), orderId = UUID.randomUUID();
        Session session = activeSession(sessionId, orderId);
        when(sessions.findByIdAndTenantIdForUpdate(sessionId, tenant)).thenReturn(Optional.of(session));
        when(sessions.save(any())).thenAnswer(inv -> inv.getArgument(0));
        Session result = service.endSession(sessionId, context);
        assertEquals(SessionStatus.COMPLETED, result.getStatus());
        assertEquals(new BigDecimal("120000.00"), result.getTimeCharge());
        verify(orders).updateTimeCharge(orderId, new BigDecimal("120000.00"), tenant);
    }

    @Test
    void endSessionCalculatesWholeBlocksFromPolicy() {
        UUID sessionId = UUID.randomUUID(), orderId = UUID.randomUUID();
        Session session = activeSession(sessionId, orderId);
        when(sessions.findByIdAndTenantIdForUpdate(sessionId, tenant)).thenReturn(Optional.of(session));
        when(sessions.save(any())).thenAnswer(inv -> inv.getArgument(0));
        service.endSession(sessionId, context);
        var error = assertThrows(IllegalStateTransitionException.class, () -> service.endSession(sessionId, context));
        assertEquals("Session", error.getEntityType());
        assertEquals("COMPLETED", error.getFromState());
        assertEquals("COMPLETED", error.getToState());
        verify(orders, times(1)).updateTimeCharge(orderId, new BigDecimal("120000.00"), tenant);
    }

    @Test
    void testCancelSession_Success() {
        UUID sessionId = UUID.randomUUID(), orderId = UUID.randomUUID();
        Session session = activeSession(sessionId, orderId);
        Order order = new Order(tenant, branch, "ORD"); order.setId(orderId);
        resource.occupy(sessionId);
        when(sessions.findByIdAndTenantIdForUpdate(sessionId, tenant)).thenReturn(Optional.of(session));
        when(orderRepository.findByIdAndTenantIdForUpdate(orderId, tenant)).thenReturn(Optional.of(order));
        when(resources.findByIdAndTenantIdForUpdate(resourceId, tenant)).thenReturn(Optional.of(resource));
        when(sessions.save(any())).thenAnswer(inv -> inv.getArgument(0));
        assertEquals(SessionStatus.CANCELLED, service.cancelSession(sessionId, context).getStatus());
        assertEquals(ResourceStatus.AVAILABLE, resource.getStatus());
        verify(orders).cancelOrderForSession(orderId, tenant);
    }

    @Test
    void transferSessionClosesSourceOpensTargetWithSameOrderAndRejectsCancelAfterTransfer() {
        UUID sessionId = UUID.randomUUID(), nextSessionId = UUID.randomUUID(), orderId = UUID.randomUUID(), targetId = UUID.randomUUID();
        UUID oldPolicyId = UUID.randomUUID(), vipPolicyId = UUID.randomUUID();
        Session current = activeSession(sessionId, orderId);
        current.setPricingPolicyId(oldPolicyId);
        resource.occupy(sessionId);

        OperationalResource target = new OperationalResource(tenant, branch, "BIA-VIP", "Bàn VIP", ResourceType.TABLE_BILLIARDS);
        target.setId(targetId);
        target.setPricingPolicyId(vipPolicyId);

        PricingPolicy vipPolicy = new PricingPolicy(tenant, "Giá VIP", PricingStrategyType.TIME_BASED, new BigDecimal("120000.00"));
        vipPolicy.setId(vipPolicyId);

        when(sessions.findByIdAndTenantIdForUpdate(sessionId, tenant)).thenReturn(Optional.of(current));
        when(resources.findByIdAndTenantIdForUpdate(resourceId, tenant)).thenReturn(Optional.of(resource));
        when(resources.findByIdAndTenantIdForUpdate(targetId, tenant)).thenReturn(Optional.of(target));
        when(policies.findByIdAndTenantId(vipPolicyId, tenant)).thenReturn(Optional.of(vipPolicy));
        when(sessions.saveAndFlush(any())).thenAnswer(inv -> {
            Session s = inv.getArgument(0);
            if (s.getId() == null) s.setId(nextSessionId);
            return s;
        });

        Session next = service.transferSession(sessionId, targetId, null, context);

        assertEquals(SessionStatus.COMPLETED, current.getStatus());
        assertEquals(new BigDecimal("120000.00"), current.getTimeCharge());
        assertEquals(ResourceStatus.AVAILABLE, resource.getStatus());
        assertNull(resource.getCurrentSessionId());

        assertEquals(nextSessionId, next.getId());
        assertEquals(targetId, next.getResourceId());
        assertEquals(orderId, next.getOrderId());
        assertEquals(vipPolicyId, next.getPricingPolicyId());
        assertEquals(now, next.getStartTime());
        assertEquals(ResourceStatus.OCCUPIED, target.getStatus());
        assertEquals(nextSessionId, target.getCurrentSessionId());
        verify(orders).transferOrderToResource(orderId, targetId, nextSessionId, new BigDecimal("120000.00"), tenant);

        Order sharedOrder = new Order(tenant, branch, "ORD");
        sharedOrder.setId(orderId);
        sharedOrder.setTimeCharge(new BigDecimal("120000.00"));
        when(sessions.findByIdAndTenantIdForUpdate(nextSessionId, tenant)).thenReturn(Optional.of(next));
        when(orderRepository.findByIdAndTenantIdForUpdate(orderId, tenant)).thenReturn(Optional.of(sharedOrder));
        assertThrows(IllegalStateTransitionException.class, () -> service.cancelSession(nextSessionId, context));
    }
}
