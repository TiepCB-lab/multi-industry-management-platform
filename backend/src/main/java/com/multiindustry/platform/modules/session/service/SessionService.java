package com.multiindustry.platform.modules.session.service;

import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.util.ClockProvider;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import com.multiindustry.platform.modules.configuration.domain.RoundingModeType;
import com.multiindustry.platform.modules.configuration.repository.PricingPolicyRepository;
import com.multiindustry.platform.modules.configuration.repository.TenantConfigurationRepository;
import com.multiindustry.platform.modules.configuration.validator.ConfigurationValidator;
import com.multiindustry.platform.modules.configuration.strategy.TimeBasedPricingStrategy;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.order.service.OrderService;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.resource.service.IndustryResourcePolicy;
import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.domain.SessionStatus;
import com.multiindustry.platform.modules.session.repository.SessionRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
@Transactional
public class SessionService {
    private final SessionRepository sessions;
    private final OperationalResourceRepository resources;
    private final OrderService orders;
    private final OrderRepository orderRepository;
    private final PricingPolicyRepository policies;
    private final TimeBasedPricingStrategy pricing;
    private final ClockProvider clock;
    private final TenantConfigurationRepository configurations;
    private final ConfigurationValidator configurationValidator;
    private final IndustryResourcePolicy industryPolicy;
    private final JsonMapper json = JsonMapper.builder().build();

    public SessionService(SessionRepository sessions, OperationalResourceRepository resources, OrderService orders,
            OrderRepository orderRepository, PricingPolicyRepository policies, TimeBasedPricingStrategy pricing, ClockProvider clock,
            TenantConfigurationRepository configurations, ConfigurationValidator configurationValidator, IndustryResourcePolicy industryPolicy) {
        this.sessions = sessions;
        this.resources = resources;
        this.orders = orders;
        this.orderRepository = orderRepository;
        this.policies = policies;
        this.pricing = pricing;
        this.clock = clock;
        this.configurations = configurations;
        this.configurationValidator = configurationValidator;
        this.industryPolicy = industryPolicy;
    }

    public Session startSession(UUID resourceId, UUID pricingPolicyId, TenantContext context, UUID branchId) {
        UUID tenantId = tenant(context);
        OperationalResource resource = resources.findByIdAndTenantIdForUpdate(resourceId, tenantId).orElseThrow(SessionService::notFound);
        requireAccess(context, resource.getBranchId());
        if (branchId != null && !branchId.equals(resource.getBranchId())) throw notFound();
        industryPolicy.requireAllowed(tenantId, resource.getResourceType());
        requireStartableResource(resourceId, resource);
        PricingPolicy policy = resolveActiveTimePolicy(tenantId, resource);
        String snapshot = resolveAllowedConfigurationSnapshot(tenantId, resource.getResourceType());

        Session session = new Session();
        session.setConfigurationSnapshot(snapshot);
        session.setTenantId(tenantId);
        session.setBranchId(resource.getBranchId());
        session.setResourceId(resourceId);
        session.setPricingPolicyId(policy.getId());
        session.setPricingSnapshot(json.writeValueAsString(new PriceSnapshot(policy.getId(), policy.getName(),
                policy.getRatePerUnit(), policy.getUnitDurationMinutes(), policy.getMinimumDurationMinutes(), policy.getRoundingMode())));
        session.setStartTime(clock.now());
        session = sessions.saveAndFlush(session);
        Order order = orders.createOrder(tenantId, resource.getBranchId(), resourceId, session.getId(), session.getConfigurationSnapshot());
        session.setOrderId(order.getId());
        resource.occupy(session.getId());
        resources.save(resource);
        return sessions.save(session);
    }

    private void requireStartableResource(UUID resourceId, OperationalResource resource) {
        if (resource.getResourceType() == ResourceType.TABLE_FNB || !resource.isAvailable() || resource.getCurrentSessionId() != null
                || sessions.existsByResourceIdAndStatus(resourceId, SessionStatus.ACTIVE)) {
            throw new IllegalStateTransitionException("Bàn/phòng không sẵn sàng mở phiên");
        }
        if (pricingPolicyId == null) throw new BusinessRuleException("Vui lòng chọn bảng giá hoạt động");
        PricingPolicy policy = policies.findByIdAndTenantId(pricingPolicyId, tenantId)
                .filter(PricingPolicy::isActive).orElseThrow(() -> new BusinessRuleException("Bảng giá không tồn tại hoặc không hoạt động"));
    }

    private PricingPolicy resolveActiveTimePolicy(UUID tenantId, OperationalResource resource) {
        String missingPolicyMessage = "Bàn/phòng chưa có bảng giá hoạt động";
        if (resource.getPricingPolicyId() == null) throw new BusinessRuleException(missingPolicyMessage);
        PricingPolicy policy = policies.findByIdAndTenantId(resource.getPricingPolicyId(), tenantId)
                .filter(PricingPolicy::isActive)
                .orElseThrow(() -> new BusinessRuleException(missingPolicyMessage));
        if (policy.getStrategyType() != PricingStrategyType.TIME_BASED || policy.getRatePerUnit() == null
                || policy.getRatePerUnit().signum() < 0 || policy.getUnitDurationMinutes() <= 0
                || policy.getMinimumDurationMinutes() < 0 || policy.getRoundingMode() == null) {
            throw new BusinessRuleException("Bảng giá theo thời gian không hợp lệ");
        }
        return policy;
    }

    private String resolveAllowedConfigurationSnapshot(UUID tenantId, ResourceType resourceType) {
        var activeConfig = configurations.findByTenantIdAndStatus(tenantId, "ACTIVE");
        String snapshot = null;
        if (activeConfig.isPresent()) {
            var config = activeConfig.get();
            var data = json.readTree(config.getSchemaData());
            boolean allowed = data.path("enabledModules").path("moduleSessions").asBoolean();
            boolean resourceAllowed = false;
            for (var type : data.path("resourceTypes")) {
                if (resource.getResourceType().name().equals(type.path("code").asString()) && type.path("supportsSession").asBoolean()) resourceAllowed = true;
            snapshot = activeConfig.get().getSchemaData();
            var data = json.readTree(snapshot);
            boolean moduleAllowed = data.path("enabledModules").path("moduleSessions").asBoolean();
            boolean resourceAllowed = supportsSessionForType(data.path("resourceTypes"), resourceType);
            if (!moduleAllowed || !resourceAllowed) {
                throw new IllegalStateTransitionException("Cấu hình không cho phép mở phiên cho bàn/phòng này");
            }
        }
        if (!configurationValidator.permits(snapshot, "START_SESSION")) {
            throw new IllegalStateTransitionException("Quy tắc bàn/phòng không cho phép mở phiên");
        }
        return snapshot;
    }

    private static boolean supportsSessionForType(tools.jackson.databind.JsonNode resourceTypes, ResourceType resourceType) {
        String targetCode = resourceType.name();
        for (var type : resourceTypes) {
            if (targetCode.equals(type.path("code").asText()) && type.path("supportsSession").asBoolean()) {
                return true;
            }
        }
        return false;
    }

    public Session endSession(UUID id, TenantContext context) {
        Session session = activeLocked(id, context, SessionStatus.COMPLETED);
        requireConfiguredTransition(session, "END_SESSION");
        OffsetDateTime now = clock.now();
        TimeWindow window = new TimeWindow(session.getStartTime(), now);
        PriceSnapshot snapshot = json.readValue(session.getPricingSnapshot(), PriceSnapshot.class);
        PricingPolicy policy = new PricingPolicy();
        policy.setStrategyType(PricingStrategyType.TIME_BASED);
        policy.setRatePerUnit(snapshot.ratePerUnit());
        policy.setUnitDurationMinutes(snapshot.unitMinutes());
        policy.setMinimumDurationMinutes(snapshot.minimumMinutes());
        policy.setRoundingMode(snapshot.roundingMode());
        BigDecimal charge = pricing.calculate(window, policy).amount();
        if (session.getOrderId() == null) throw new IllegalStateTransitionException("Phiên chưa có đơn hàng");
        orders.updateTimeCharge(session.getOrderId(), charge, context.tenantId());
        session.setEndTime(now);
        session.setDurationMinutes(Math.toIntExact(window.calculateDurationMinutes()));
        session.setTimeCharge(charge);
        session.setStatus(SessionStatus.COMPLETED);
        session.setUpdatedAt(now);
        return sessions.save(session);
    }

    public Session cancelSession(UUID id, TenantContext context) {
        Session session = activeLocked(id, context, SessionStatus.CANCELLED);
        requireConfiguredTransition(session, "CANCEL_SESSION");
        if (session.getOrderId() == null) throw new IllegalStateTransitionException("Phiên chưa có đơn hàng");
        Order order = orderRepository.findByIdAndTenantIdForUpdate(session.getOrderId(), context.tenantId()).orElseThrow(SessionService::notFound);
        if (order.getStatus() != OrderStatus.OPEN || !order.getItems().isEmpty()) {
            throw new IllegalStateTransitionException("Không thể hủy phiên khi đơn có món hoặc không còn mở");
        }
        OperationalResource resource = resources.findByIdAndTenantIdForUpdate(session.getResourceId(), context.tenantId()).orElseThrow(SessionService::notFound);
        if (resource.getStatus() != ResourceStatus.OCCUPIED || !id.equals(resource.getCurrentSessionId())) {
            throw new IllegalStateTransitionException("Bàn/phòng không còn thuộc phiên này");
        }
        if (!configurationValidator.permits(session.getConfigurationSnapshot(), "RELEASE_RESOURCE")) {
            throw new IllegalStateTransitionException("Quy tắc bàn/phòng không cho phép trả bàn");
        }
        orders.cancelOrderForSession(order.getId(), context.tenantId());
        resource.release();
        resources.save(resource);
        OffsetDateTime now = clock.now();
        session.setStatus(SessionStatus.CANCELLED);
        session.setEndTime(now);
        session.setTimeCharge(BigDecimal.ZERO);
        session.setUpdatedAt(now);
        return sessions.save(session);
    }

    @Transactional(readOnly = true)
    public Session getSessionById(UUID id, TenantContext context) {
        Session session = sessions.findByIdAndTenantId(id, tenant(context)).orElseThrow(SessionService::notFound);
        requireAccess(context, session.getBranchId());
        return session;
    }

    @Transactional(readOnly = true)
    public List<Session> listSessions(UUID branchId, SessionStatus status, TenantContext context) {
        UUID tenantId = tenant(context);
        requireAccess(context, branchId);
        if (status != null) {
            return sessions.findByTenantIdAndBranchIdAndStatusOrderByStartTimeDesc(tenantId, branchId, status);
        }
        return sessions.findByTenantIdAndBranchIdOrderByStartTimeDesc(tenantId, branchId);
    }

    private Session activeLocked(UUID id, TenantContext context, SessionStatus targetStatus) {
        Session session = sessions.findByIdAndTenantIdForUpdate(id, tenant(context)).orElseThrow(SessionService::notFound);
        requireAccess(context, session.getBranchId());
        if (session.getStatus() != SessionStatus.ACTIVE) {
            throw new IllegalStateTransitionException("Phiên không ở trạng thái hoạt động", "Session",
                    session.getStatus().name(), targetStatus.name());
        }
        return session;
    }

    private static UUID tenant(TenantContext context) {
        if (context == null || context.tenantId() == null) throw notFound();
        return context.tenantId();
    }

    private void requireConfiguredTransition(Session session, String event) {
        if (session.getConfigurationSnapshot() != null && !configurationValidator.permits(session.getConfigurationSnapshot(), event)) {
            throw new IllegalStateTransitionException("Quy tắc phiên không cho phép thao tác này");
        }
    }

    private static void requireAccess(TenantContext context, UUID branchId) {
        if (!context.isBranchAccessible(branchId)) throw notFound();
    }

    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("Không tìm thấy phiên hoặc bàn/phòng");
    }

    private record PriceSnapshot(UUID policyId, String name, BigDecimal ratePerUnit, int unitMinutes,
                                 int minimumMinutes, RoundingModeType roundingMode) { }
}
