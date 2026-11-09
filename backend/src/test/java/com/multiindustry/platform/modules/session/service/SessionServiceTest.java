package com.multiindustry.platform.modules.session.service;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import com.multiindustry.platform.modules.configuration.domain.RoundingModeType;
import com.multiindustry.platform.modules.configuration.repository.PricingPolicyRepository;
import com.multiindustry.platform.modules.configuration.strategy.TimeBasedPricingStrategy;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.service.OrderService;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.domain.SessionStatus;
import com.multiindustry.platform.modules.session.repository.SessionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SessionServiceTest {

    @Mock
    private SessionRepository sessionRepository;

    @Mock
    private OperationalResourceRepository resourceRepository;

    @Mock
    private OrderService orderService;

    @Mock
    private PricingPolicyRepository pricingPolicyRepository;

    @Mock
    private TimeBasedPricingStrategy pricingStrategy;

    private SessionService sessionService;

    private UUID tenantId;
    private UUID branchId;
    private UUID resourceId;
    private OperationalResource resource;

    @BeforeEach
    void setUp() {
        sessionService = new SessionService(
                sessionRepository,
                resourceRepository,
                orderService,
                pricingPolicyRepository,
                pricingStrategy
        );

        tenantId = UUID.randomUUID();
        branchId = UUID.randomUUID();
        resourceId = UUID.randomUUID();

        resource = new OperationalResource(tenantId, branchId, "BIA-01", "Bàn Bi-a 1", ResourceType.TABLE_BILLIARDS);
        resource.setId(resourceId);
        resource.setStatus(ResourceStatus.AVAILABLE);
    }

    @Test
    @DisplayName("startSession thành công: Khóa resource, tạo Session ACTIVE, mở Order, chuyển resource sang OCCUPIED")
    void testStartSession_Success() {
        when(resourceRepository.findByIdAndTenantIdForUpdate(resourceId, tenantId))
                .thenReturn(Optional.of(resource));
        when(sessionRepository.findByResourceIdAndStatus(resourceId, SessionStatus.ACTIVE))
                .thenReturn(Optional.empty());

        UUID orderId = UUID.randomUUID();
        Order order = new Order(tenantId, branchId, "ORD-123");
        order.setId(orderId);
        when(orderService.createOrder(eq(tenantId), eq(branchId), eq(resourceId), any()))
                .thenReturn(order);

        when(sessionRepository.save(any(Session.class)))
                .thenAnswer(invocation -> {
                    Session s = invocation.getArgument(0);
                    if (s.getId() == null) {
                        s.setId(UUID.randomUUID());
                    }
                    return s;
                });

        Session session = sessionService.startSession(resourceId, tenantId, branchId);

        assertNotNull(session);
        assertEquals(SessionStatus.ACTIVE, session.getStatus());
        assertEquals(resourceId, session.getResourceId());
        assertEquals(tenantId, session.getTenantId());
        assertEquals(orderId, session.getOrderId());
        assertEquals(ResourceStatus.OCCUPIED, resource.getStatus());

        verify(resourceRepository).findByIdAndTenantIdForUpdate(resourceId, tenantId);
        verify(orderService).createOrder(eq(tenantId), eq(branchId), eq(resourceId), eq(session.getId()));
        verify(resourceRepository).save(resource);
    }

    @Test
    @DisplayName("startSession thất bại: Ném BusinessRuleException khi resource đang OCCUPIED")
    void testStartSession_ResourceNotAvailable_ThrowsException() {
        resource.setStatus(ResourceStatus.OCCUPIED);
        when(resourceRepository.findByIdAndTenantIdForUpdate(resourceId, tenantId))
                .thenReturn(Optional.of(resource));

        assertThrows(BusinessRuleException.class, () ->
                sessionService.startSession(resourceId, tenantId, branchId)
        );

        verify(sessionRepository, never()).save(any());
        verify(orderService, never()).createOrder(any(), any(), any(), any());
    }

    @Test
    @DisplayName("endSession thành công: Lấy giờ UTC, tính cước giờ theo Strategy, chuyển COMPLETED và chốt cước vào Order")
    void testEndSession_Success() {
        UUID sessionId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID policyId = UUID.randomUUID();

        Session session = new Session();
        session.setId(sessionId);
        session.setTenantId(tenantId);
        session.setBranchId(branchId);
        session.setResourceId(resourceId);
        session.setOrderId(orderId);
        session.setPricingPolicyId(policyId);
        session.setStatus(SessionStatus.ACTIVE);
        session.setStartTime(OffsetDateTime.now(ZoneOffset.UTC).minusHours(2));

        PricingPolicy policy = new PricingPolicy(tenantId, "Giá bi-a", PricingStrategyType.TIME_BASED, BigDecimal.valueOf(60000));
        policy.setId(policyId);
        policy.setRoundingMode(RoundingModeType.CEILING);

        when(sessionRepository.findByIdAndTenantId(sessionId, tenantId))
                .thenReturn(Optional.of(session));
        when(pricingPolicyRepository.findByIdAndTenantId(policyId, tenantId))
                .thenReturn(Optional.of(policy));
        when(pricingStrategy.calculate(any(TimeWindow.class), eq(policy)))
                .thenReturn(Money.of(BigDecimal.valueOf(120000)));
        when(sessionRepository.save(any(Session.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        Session ended = sessionService.endSession(sessionId, tenantId);

        assertNotNull(ended);
        assertEquals(SessionStatus.COMPLETED, ended.getStatus());
        assertNotNull(ended.getEndTime());
        assertTrue(ended.getDurationMinutes() >= 119);
        assertEquals(new BigDecimal("120000.00"), ended.getTimeCharge());

        verify(orderService).updateTimeCharge(orderId, new BigDecimal("120000.00"), tenantId);
        verify(sessionRepository).save(session);
    }

    @Test
    @DisplayName("Kết thúc phiên áp dụng làm tròn block từ bảng giá")
    void endSessionCalculatesWholeBlocksFromPolicy() {
        UUID sessionId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID policyId = UUID.randomUUID();
        Session session = new Session();
        session.setId(sessionId);
        session.setTenantId(tenantId);
        session.setOrderId(orderId);
        session.setPricingPolicyId(policyId);
        session.setStatus(SessionStatus.ACTIVE);
        session.setStartTime(OffsetDateTime.now(ZoneOffset.UTC).minusMinutes(61));

        PricingPolicy policy = new PricingPolicy(tenantId, "Giá bi-a", PricingStrategyType.TIME_BASED,
                new BigDecimal("60000.00"));
        policy.setUnitDurationMinutes(60);
        policy.setMinimumDurationMinutes(15);
        policy.setRoundingMode(RoundingModeType.CEILING);
        when(sessionRepository.findByIdAndTenantId(sessionId, tenantId)).thenReturn(Optional.of(session));
        when(pricingPolicyRepository.findByIdAndTenantId(policyId, tenantId)).thenReturn(Optional.of(policy));
        when(sessionRepository.save(any(Session.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(pricingStrategy.calculate(any(TimeWindow.class), eq(policy))).thenCallRealMethod();

        assertEquals(new BigDecimal("120000.00"), sessionService.endSession(sessionId, tenantId).getTimeCharge());
        verify(orderService).updateTimeCharge(orderId, new BigDecimal("120000.00"), tenantId);
    }

    @Test
    @DisplayName("cancelSession thành công: Đổi CANCELLED, cước 0đ, giải phóng tài nguyên về AVAILABLE và hủy Order")
    void testCancelSession_Success() {
        UUID sessionId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        Session session = new Session();
        session.setId(sessionId);
        session.setTenantId(tenantId);
        session.setBranchId(branchId);
        session.setResourceId(resourceId);
        session.setOrderId(orderId);
        session.setStatus(SessionStatus.ACTIVE);
        session.setStartTime(OffsetDateTime.now(ZoneOffset.UTC).minusMinutes(10));

        resource.setStatus(ResourceStatus.OCCUPIED);
        resource.setCurrentSessionId(sessionId);

        when(sessionRepository.findByIdAndTenantId(sessionId, tenantId))
                .thenReturn(Optional.of(session));
        when(resourceRepository.findByIdAndTenantId(resourceId, tenantId))
                .thenReturn(Optional.of(resource));
        when(sessionRepository.save(any(Session.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        Session cancelled = sessionService.cancelSession(sessionId, tenantId);

        assertNotNull(cancelled);
        assertEquals(SessionStatus.CANCELLED, cancelled.getStatus());
        assertEquals(BigDecimal.ZERO, cancelled.getTimeCharge());
        assertEquals(ResourceStatus.AVAILABLE, resource.getStatus());
        assertNull(resource.getCurrentSessionId());

        verify(resourceRepository).save(resource);
        verify(orderService).cancelOrderForSession(orderId, tenantId);
    }
}
