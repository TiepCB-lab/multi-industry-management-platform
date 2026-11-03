package com.multiindustry.platform.modules.session.service;

import com.multiindustry.platform.common.domain.Money;
import com.multiindustry.platform.common.domain.TimeWindow;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.repository.PricingPolicyRepository;
import com.multiindustry.platform.modules.configuration.strategy.TimeBasedPricingStrategy;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.service.OrderService;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.domain.SessionStatus;
import com.multiindustry.platform.modules.session.repository.SessionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

/**
 * Service điều phối mở/kết thúc phiên chơi, tính cước giờ và liên kết đơn hàng.
 */
@Service
@Transactional
public class SessionService {

    private static final Logger log = LoggerFactory.getLogger(SessionService.class);

    private final SessionRepository sessionRepository;
    private final OperationalResourceRepository operationalResourceRepository;
    private final OrderService orderService;
    private final PricingPolicyRepository pricingPolicyRepository;
    private final TimeBasedPricingStrategy timeBasedPricingStrategy;

    public SessionService(SessionRepository sessionRepository,
                          OperationalResourceRepository operationalResourceRepository,
                          OrderService orderService,
                          PricingPolicyRepository pricingPolicyRepository,
                          TimeBasedPricingStrategy timeBasedPricingStrategy) {
        this.sessionRepository = sessionRepository;
        this.operationalResourceRepository = operationalResourceRepository;
        this.orderService = orderService;
        this.pricingPolicyRepository = pricingPolicyRepository;
        this.timeBasedPricingStrategy = timeBasedPricingStrategy;
    }

    /**
     * Mở phiên sử dụng bàn bi-a / phòng karaoke.
     * 1. Khóa bi quan Resource bằng findByIdAndTenantIdForUpdate chống Race Condition.
     * 2. Kiểm tra status == AVAILABLE.
     * 3. Tạo bản ghi Session (ACTIVE) với snapshot chính sách giá.
     * 4. Gọi OrderService tạo Order mở (OPEN).
     * 5. Cập nhật Resource sang OCCUPIED.
     */
    public Session startSession(UUID resourceId, UUID tenantId, UUID branchId) {
        log.info("Bắt đầu mở phiên: resourceId={}, tenantId={}, branchId={}", resourceId, tenantId, branchId);

        // 1. Khóa bi quan tài nguyên
        OperationalResource resource = operationalResourceRepository.findByIdAndTenantIdForUpdate(resourceId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Tài nguyên không tồn tại: " + resourceId));

        // 2. Kiểm tra trạng thái khả dụng
        if (!resource.isAvailable()) {
            throw new BusinessRuleException("Tài nguyên '" + resource.getName() + "' hiện không khả dụng (Trạng thái: " + resource.getStatus() + ")");
        }

        // Kiểm tra xem đã có phiên ACTIVE nào chưa (phòng thủ thêm tầng ứng dụng bên cạnh Partial Unique Index)
        Optional<Session> existingSession = sessionRepository.findByResourceIdAndStatus(resourceId, SessionStatus.ACTIVE);
        if (existingSession.isPresent()) {
            throw new BusinessRuleException("Tài nguyên '" + resource.getName() + "' đang có một phiên hoạt động: " + existingSession.get().getId());
        }

        UUID effectiveBranchId = branchId != null ? branchId : resource.getBranchId();

        // Lấy chính sách giá
        UUID policyId = resource.getPricingPolicyId();
        PricingPolicy policy = null;
        if (policyId != null) {
            policy = pricingPolicyRepository.findByIdAndTenantId(policyId, tenantId).orElse(null);
        }
        if (policy == null) {
            policy = pricingPolicyRepository.findAllByTenantId(tenantId).stream().findFirst().orElse(null);
            if (policy != null) {
                policyId = policy.getId();
            }
        }

        String pricingSnapshot = buildPricingSnapshot(policy);

        // 3. Tạo Session ACTIVE
        Session session = new Session();
        session.setTenantId(tenantId);
        session.setBranchId(effectiveBranchId);
        session.setResourceId(resourceId);
        session.setPricingPolicyId(policyId != null ? policyId : UUID.randomUUID());
        session.setPricingSnapshot(pricingSnapshot);
        session.setStartTime(OffsetDateTime.now(ZoneOffset.UTC));
        session.setStatus(SessionStatus.ACTIVE);
        session.setTimeCharge(BigDecimal.ZERO);
        session.setDurationMinutes(0);
        session = sessionRepository.save(session);

        // 4. Tạo Order mở liên kết với Session
        Order order = orderService.createOrder(tenantId, effectiveBranchId, resourceId, session.getId());
        session.setOrderId(order.getId());
        session = sessionRepository.save(session);

        // 5. Cập nhật Resource sang OCCUPIED
        resource.occupy(session.getId());
        operationalResourceRepository.save(resource);

        log.info("Mở phiên thành công: sessionId={}, orderId={}, resourceId={}", session.getId(), order.getId(), resourceId);
        return session;
    }

    /**
     * Kết thúc phiên chơi, tính tiền giờ và chốt đơn chờ thanh toán.
     * 1. Lấy thời gian server hiện tại UTC.
     * 2. Tính cước giờ theo TimeBasedPricingStrategy.
     * 3. Cập nhật Session sang COMPLETED.
     * 4. Gán cước giờ vào Order liên kết và chuyển Order sang PENDING_PAYMENT.
     */
    public Session endSession(UUID sessionId, UUID tenantId) {
        log.info("Kết thúc phiên: sessionId={}, tenantId={}", sessionId, tenantId);

        Session session = sessionRepository.findByIdAndTenantId(sessionId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiên với ID: " + sessionId));

        if (session.getStatus() != SessionStatus.ACTIVE) {
            throw new BusinessRuleException("Phiên không ở trạng thái hoạt động (Trạng thái hiện tại: " + session.getStatus() + ")");
        }

        // 1. Mốc thời gian UTC server authoritative
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        session.setEndTime(now);

        TimeWindow window = new TimeWindow(session.getStartTime(), now);
        long durationMinutes = window.calculateDurationMinutes();
        session.setDurationMinutes((int) durationMinutes);

        // 2. Tính cước giờ
        PricingPolicy policy = null;
        if (session.getPricingPolicyId() != null) {
            policy = pricingPolicyRepository.findByIdAndTenantId(session.getPricingPolicyId(), tenantId).orElse(null);
        }

        BigDecimal chargeAmount;
        if (policy != null) {
            Money calculated = timeBasedPricingStrategy.calculate(window, policy);
            chargeAmount = calculated.amount();
        } else {
            // Giá mặc định phòng khi chưa cấu hình policy: 60,000 VND / giờ (1,000 VND / phút, tối thiểu 15 phút)
            long billedMinutes = Math.max(durationMinutes, 15L);
            chargeAmount = BigDecimal.valueOf(billedMinutes)
                    .multiply(BigDecimal.valueOf(1000))
                    .setScale(2, RoundingMode.CEILING);
        }

        session.setTimeCharge(chargeAmount);

        // 3. Cập nhật Session sang COMPLETED
        session.setStatus(SessionStatus.COMPLETED);
        session.setUpdatedAt(now);
        session = sessionRepository.save(session);

        // 4. Gán cước giờ vào Order và chuyển sang PENDING_PAYMENT
        if (session.getOrderId() != null) {
            orderService.updateTimeCharge(session.getOrderId(), chargeAmount, tenantId);
        }

        log.info("Chốt phiên thành công: sessionId={}, durationMinutes={}, timeCharge={}", session.getId(), session.getDurationMinutes(), session.getTimeCharge());
        return session;
    }

    /**
     * Hủy phiên chơi (cho cấp quản lý).
     * Đổi trạng thái Session sang CANCELLED, giải phóng bàn và hủy Order.
     */
    public Session cancelSession(UUID sessionId, UUID tenantId) {
        log.info("Hủy phiên: sessionId={}, tenantId={}", sessionId, tenantId);

        Session session = sessionRepository.findByIdAndTenantId(sessionId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiên với ID: " + sessionId));

        if (session.getStatus() != SessionStatus.ACTIVE) {
            throw new BusinessRuleException("Chỉ có thể hủy phiên đang ở trạng thái ACTIVE (Trạng thái hiện tại: " + session.getStatus() + ")");
        }

        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        session.setStatus(SessionStatus.CANCELLED);
        session.setEndTime(now);
        session.setTimeCharge(BigDecimal.ZERO);
        session.setUpdatedAt(now);
        session = sessionRepository.save(session);

        // Giải phóng tài nguyên về AVAILABLE
        operationalResourceRepository.findByIdAndTenantId(session.getResourceId(), tenantId)
                .ifPresent(resource -> {
                    resource.release();
                    operationalResourceRepository.save(resource);
                });

        // Hủy Order liên kết
        if (session.getOrderId() != null) {
            orderService.cancelOrderForSession(session.getOrderId(), tenantId);
        }

        log.info("Hủy phiên thành công: sessionId={}", sessionId);
        return session;
    }

    @Transactional(readOnly = true)
    public Session getSessionById(UUID sessionId, UUID tenantId) {
        return sessionRepository.findByIdAndTenantId(sessionId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy phiên với ID: " + sessionId));
    }

    private String buildPricingSnapshot(PricingPolicy policy) {
        if (policy == null) {
            return "{\"ratePerUnit\":60000.00,\"unitMinutes\":60,\"minimumMinutes\":15,\"roundingMode\":\"CEILING\"}";
        }
        return String.format(
                "{\"policyId\":\"%s\",\"name\":\"%s\",\"ratePerUnit\":%s,\"unitMinutes\":%d,\"minimumMinutes\":%d,\"roundingMode\":\"%s\"}",
                policy.getId() != null ? policy.getId().toString() : "",
                policy.getName() != null ? policy.getName().replace("\"", "\\\"") : "Default",
                policy.getRatePerUnit() != null ? policy.getRatePerUnit().toPlainString() : "0.00",
                policy.getUnitDurationMinutes(),
                policy.getMinimumDurationMinutes(),
                policy.getRoundingMode() != null ? policy.getRoundingMode().name() : "CEILING"
        );
    }
}
