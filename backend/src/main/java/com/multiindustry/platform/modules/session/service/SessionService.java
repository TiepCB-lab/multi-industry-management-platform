package com.multiindustry.platform.modules.session.service;

import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.util.BusinessTimeWindow;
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
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.EnumSet;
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
    private final com.multiindustry.platform.modules.tenant.service.TenantService tenants;
    private final JsonMapper json = JsonMapper.builder().build();

    public SessionService(SessionRepository sessions, OperationalResourceRepository resources, OrderService orders,
            OrderRepository orderRepository, PricingPolicyRepository policies, TimeBasedPricingStrategy pricing, ClockProvider clock,
            TenantConfigurationRepository configurations, ConfigurationValidator configurationValidator, IndustryResourcePolicy industryPolicy,
            com.multiindustry.platform.modules.tenant.service.TenantService tenants) {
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
        this.tenants = tenants;
    }

    public Session startSession(UUID resourceId, UUID pricingPolicyId, TenantContext context, UUID branchId) {
        UUID tenantId = tenant(context);
        tenants.lockActive(tenantId);
        OperationalResource resource = resources.findByIdAndTenantIdForUpdate(resourceId, tenantId).orElseThrow(SessionService::notFound);
        validateResourceReadyForStart(resource, resourceId, tenantId, branchId, context);
        if (pricingPolicyId == null) throw new BusinessRuleException("Vui lòng chọn bảng giá hoạt động");
        PricingPolicy policy = validateTimePricingPolicy(pricingPolicyId, tenantId);
        String configSnapshot = resolveActiveSessionConfig(tenantId, resource.getResourceType());
        if (!configurationValidator.permits(configSnapshot, "START_SESSION")) {
            throw new IllegalStateTransitionException("Quy tắc bàn/phòng không cho phép mở phiên");
        }
        Session session = new Session();
        session.setTenantId(tenantId);
        session.setBranchId(resource.getBranchId());
        session.setResourceId(resourceId);
        session.setPricingPolicyId(policy.getId());
        session.setPricingSnapshot(buildPricingSnapshot(policy));
        session.setConfigurationSnapshot(configSnapshot);
        session.setStartTime(clock.now());
        session = sessions.saveAndFlush(session);
        Order order = orders.createOrder(tenantId, resource.getBranchId(), resourceId, session.getId(), configSnapshot);
        session.setOrderId(order.getId());
        resource.occupy(session.getId());
        resources.save(resource);
        return sessions.save(session);
    }

    private void validateResourceReadyForStart(OperationalResource resource, UUID resourceId, UUID tenantId,
                                               UUID branchId, TenantContext context) {
        requireAccess(context, resource.getBranchId());
        if (branchId != null && !branchId.equals(resource.getBranchId())) throw notFound();
        industryPolicy.requireAllowed(tenantId, resource.getResourceType());
        boolean busy = resource.getResourceType() == ResourceType.TABLE_FNB
                || !resource.isAvailable()
                || resource.getCurrentSessionId() != null
                || sessions.existsByResourceIdAndStatus(resourceId, SessionStatus.ACTIVE);
        if (busy) {
            throw new IllegalStateTransitionException("Bàn/phòng không sẵn sàng mở phiên");
        }
    }

    private String resolveActiveSessionConfig(UUID tenantId, ResourceType resourceType) {
        var activeConfig = configurations.findByTenantIdAndStatus(tenantId, "ACTIVE");
        if (activeConfig.isEmpty()) {
            return null;
        }
        var config = activeConfig.get();
        var data = json.readTree(config.getSchemaData());
        boolean allowed = data.path("enabledModules").path("moduleSessions").asBoolean();
        boolean resourceAllowed = false;
        for (var type : data.path("resourceTypes")) {
            if (resourceType.name().equals(type.path("code").asString()) && type.path("supportsSession").asBoolean()) {
                resourceAllowed = true;
            }
        }
        if (!allowed || !resourceAllowed) {
            throw new IllegalStateTransitionException("Cấu hình không cho phép mở phiên cho bàn/phòng này");
        }
        return config.getSchemaData();
    }

    private String buildPricingSnapshot(PricingPolicy policy) {
        return json.writeValueAsString(new PriceSnapshot(policy.getId(), policy.getName(),
                policy.getRatePerUnit(), policy.getUnitDurationMinutes(), policy.getMinimumDurationMinutes(), policy.getRoundingMode()));
    }

    public Session transferSession(UUID id, UUID targetResourceId, UUID pricingPolicyId, TenantContext context) {
        UUID tenantId = tenant(context);
        tenants.lockActive(tenantId);
        if (targetResourceId == null) {
            throw new BusinessRuleException("Vui lòng chọn bàn/phòng đích");
        }
        Session current = activeLocked(id, context, SessionStatus.COMPLETED);
        if (targetResourceId.equals(current.getResourceId())) {
            throw new BusinessRuleException("Bàn/phòng đích phải khác bàn/phòng hiện tại");
        }
        requireConfiguredTransition(current, "END_SESSION");
        requireConfiguredTransition(current, "RELEASE_RESOURCE");
        requireConfiguredTransition(current, "START_SESSION");

        ResourcePair pair = lockResourcesInOrder(current.getResourceId(), targetResourceId, tenantId);
        validateTransferResources(current, pair.source(), pair.target(), targetResourceId, tenantId);

        UUID effectivePolicyId = resolveTransferPolicyId(pricingPolicyId, pair.target(), current);
        PricingPolicy policy = validateTimePricingPolicy(effectivePolicyId, tenantId);

        OffsetDateTime now = clock.now();
        TimeWindow window = new TimeWindow(current.getStartTime(), now);
        BigDecimal segmentCharge = calculateSnapshotCharge(window, current.getPricingSnapshot());
        closeTransferredSegment(current, now, window, segmentCharge);
        pair.source().release();
        resources.save(pair.source());

        Session next = openTransferredSegment(current, targetResourceId, policy, now);
        orders.transferOrderToResource(current.getOrderId(), targetResourceId, next.getId(), segmentCharge, tenantId);
        pair.target().occupy(next.getId());
        resources.save(pair.target());
        return next;
    }

    private ResourcePair lockResourcesInOrder(UUID sourceId, UUID targetId, UUID tenantId) {
        if (sourceId.compareTo(targetId) < 0) {
            OperationalResource source = resources.findByIdAndTenantIdForUpdate(sourceId, tenantId).orElseThrow(SessionService::notFound);
            OperationalResource target = resources.findByIdAndTenantIdForUpdate(targetId, tenantId).orElseThrow(SessionService::notFound);
            return new ResourcePair(source, target);
        }
        OperationalResource target = resources.findByIdAndTenantIdForUpdate(targetId, tenantId).orElseThrow(SessionService::notFound);
        OperationalResource source = resources.findByIdAndTenantIdForUpdate(sourceId, tenantId).orElseThrow(SessionService::notFound);
        return new ResourcePair(source, target);
    }

    private void validateTransferResources(Session current, OperationalResource source, OperationalResource target,
                                           UUID targetResourceId, UUID tenantId) {
        if (!current.getBranchId().equals(source.getBranchId()) || !current.getBranchId().equals(target.getBranchId())) {
            throw notFound();
        }
        if (source.getStatus() != ResourceStatus.OCCUPIED || !current.getId().equals(source.getCurrentSessionId())) {
            throw new IllegalStateTransitionException("Bàn/phòng hiện tại không còn thuộc phiên này");
        }
        industryPolicy.requireAllowed(tenantId, target.getResourceType());
        boolean targetBusy = target.getResourceType() == ResourceType.TABLE_FNB
                || !target.isAvailable()
                || target.getCurrentSessionId() != null
                || sessions.existsByResourceIdAndStatus(targetResourceId, SessionStatus.ACTIVE);
        if (targetBusy) {
            throw new IllegalStateTransitionException("Bàn/phòng đích không sẵn sàng để chuyển");
        }
        if (current.getOrderId() == null) {
            throw new IllegalStateTransitionException("Phiên chưa có đơn hàng");
        }
    }

    private static UUID resolveTransferPolicyId(UUID requestedPolicyId, OperationalResource target, Session current) {
        UUID effectivePolicyId = requestedPolicyId;
        if (effectivePolicyId == null) {
            effectivePolicyId = target.getPricingPolicyId();
        }
        if (effectivePolicyId == null) {
            effectivePolicyId = current.getPricingPolicyId();
        }
        if (effectivePolicyId == null) {
            throw new BusinessRuleException("Vui lòng chọn bảng giá hoạt động");
        }
        return effectivePolicyId;
    }

    private void closeTransferredSegment(Session current, OffsetDateTime now, TimeWindow window, BigDecimal segmentCharge) {
        current.setEndTime(now);
        current.setDurationMinutes(Math.toIntExact(window.calculateDurationMinutes()));
        current.setTimeCharge(segmentCharge);
        current.setStatus(SessionStatus.COMPLETED);
        current.setUpdatedAt(now);
        sessions.saveAndFlush(current);
    }

    private Session openTransferredSegment(Session current, UUID targetResourceId, PricingPolicy policy, OffsetDateTime now) {
        Session next = new Session();
        next.setTenantId(current.getTenantId());
        next.setBranchId(current.getBranchId());
        next.setResourceId(targetResourceId);
        next.setOrderId(current.getOrderId());
        next.setPricingPolicyId(policy.getId());
        next.setPricingSnapshot(buildPricingSnapshot(policy));
        next.setConfigurationSnapshot(current.getConfigurationSnapshot());
        next.setStartTime(now);
        return sessions.saveAndFlush(next);
    }

    private record ResourcePair(OperationalResource source, OperationalResource target) { }

    public Session endSession(UUID id, TenantContext context) {
        Session session = activeLocked(id, context, SessionStatus.COMPLETED);
        requireConfiguredTransition(session, "END_SESSION");
        OffsetDateTime now = clock.now();
        TimeWindow window = new TimeWindow(session.getStartTime(), now);
        BigDecimal charge = calculateSnapshotCharge(window, session.getPricingSnapshot());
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
        if (order.getStatus() != OrderStatus.OPEN || !order.getItems().isEmpty()
                || (order.getTimeCharge() != null && order.getTimeCharge().signum() > 0)
                || sessions.countByOrderId(order.getId()) > 1) {
            throw new IllegalStateTransitionException("Không thể hủy phiên khi đơn có món, đã chuyển bàn hoặc không còn mở");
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
        return querySessions(branchId, new SessionListFilter(status, null, null, null, null), context);
    }

    @Transactional(readOnly = true)
    public List<Session> listSessions(UUID branchId, SessionListFilter filter, TenantContext context) {
        SessionListFilter effectiveFilter = filter != null ? filter : new SessionListFilter(null, null, null, null, null);
        return querySessions(branchId, effectiveFilter, context);
    }

    private List<Session> querySessions(UUID branchId, SessionListFilter filter, TenantContext context) {
        UUID tenantId = tenant(context);
        requireAccess(context, branchId);
        BusinessTimeWindow.validateRange(filter.from(), filter.to());
        if (!hasSessionFilter(filter)) {
            return listUnfilteredSessions(tenantId, branchId, filter.status());
        }
        EnumSet<SessionStatus> effectiveStatuses = resolveSessionStatuses(filter.status(), filter.statuses());
        return sessions.findFiltered(
                tenantId,
                branchId,
                effectiveStatuses,
                BusinessTimeWindow.rangeStart(filter.from()),
                BusinessTimeWindow.rangeEnd(filter.to()),
                BusinessTimeWindow.limitPageable(filter.limit()));
    }

    private List<Session> listUnfilteredSessions(UUID tenantId, UUID branchId, SessionStatus status) {
        return status != null
                ? sessions.findByTenantIdAndBranchIdAndStatusOrderByStartTimeDesc(tenantId, branchId, status)
                : sessions.findByTenantIdAndBranchIdOrderByStartTimeDesc(tenantId, branchId);
    }

    private static boolean hasSessionFilter(SessionListFilter filter) {
        boolean hasStatuses = filter.statuses() != null && !filter.statuses().isEmpty();
        return hasStatuses || filter.from() != null || filter.to() != null || filter.limit() != null;
    }

    private static EnumSet<SessionStatus> resolveSessionStatuses(SessionStatus status, Collection<SessionStatus> statuses) {
        EnumSet<SessionStatus> resolved = EnumSet.noneOf(SessionStatus.class);
        if (statuses != null) resolved.addAll(statuses);
        if (status != null) resolved.add(status);
        return resolved.isEmpty() ? EnumSet.allOf(SessionStatus.class) : resolved;
    }

    public record SessionListFilter(
            SessionStatus status,
            Collection<SessionStatus> statuses,
            LocalDate from,
            LocalDate to,
            Integer limit) { }

    @Transactional(readOnly = true)
    public List<Session> listSessionsByOrder(UUID orderId, TenantContext context) {
        UUID tenantId = tenant(context);
        Order order = orderRepository.findByIdAndTenantId(orderId, tenantId).orElseThrow(SessionService::notFound);
        requireAccess(context, order.getBranchId());
        return sessions.findByTenantIdAndOrderIdOrderByStartTimeAsc(tenantId, orderId);
    }

    private PricingPolicy validateTimePricingPolicy(UUID pricingPolicyId, UUID tenantId) {
        PricingPolicy policy = policies.findByIdAndTenantId(pricingPolicyId, tenantId)
                .filter(PricingPolicy::isActive)
                .orElseThrow(() -> new BusinessRuleException("Bảng giá không tồn tại hoặc không hoạt động"));
        if (policy.getStrategyType() != PricingStrategyType.TIME_BASED || policy.getRatePerUnit() == null
                || policy.getRatePerUnit().signum() < 0 || policy.getUnitDurationMinutes() <= 0
                || policy.getMinimumDurationMinutes() < 0 || policy.getRoundingMode() == null) {
            throw new BusinessRuleException("Bảng giá theo thời gian không hợp lệ");
        }
        return policy;
    }

    private BigDecimal calculateSnapshotCharge(TimeWindow window, String pricingSnapshot) {
        PriceSnapshot snapshot = json.readValue(pricingSnapshot, PriceSnapshot.class);
        PricingPolicy policy = new PricingPolicy();
        policy.setStrategyType(PricingStrategyType.TIME_BASED);
        policy.setRatePerUnit(snapshot.ratePerUnit());
        policy.setUnitDurationMinutes(snapshot.unitMinutes());
        policy.setMinimumDurationMinutes(snapshot.minimumMinutes());
        policy.setRoundingMode(snapshot.roundingMode());
        return pricing.calculate(window, policy).amount();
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
