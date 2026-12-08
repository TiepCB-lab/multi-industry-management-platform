package com.multiindustry.platform.modules.order.service;

import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderItem;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.payment.domain.PaymentRecord;
import com.multiindustry.platform.modules.payment.repository.PaymentRecordRepository;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.repository.SessionRepository;
import com.multiindustry.platform.modules.tenant.domain.Branch;
import com.multiindustry.platform.modules.tenant.domain.Tenant;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import com.multiindustry.platform.modules.tenant.repository.TenantRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service tổng hợp dữ liệu hóa đơn thanh toán hoặc phiếu tạm tính cho từng đơn hàng.
 */
@Service
public class OrderReceiptService {

    private static final String ORDER_NOT_FOUND = "Không tìm thấy đơn hàng";
    private static final String ORDER_ENTITY = "Order";

    private final OrderRepository orderRepository;
    private final SessionRepository sessionRepository;
    private final PaymentRecordRepository paymentRecordRepository;
    private final OperationalResourceRepository resourceRepository;
    private final TenantRepository tenantRepository;
    private final BranchRepository branchRepository;

    public OrderReceiptService(
            OrderRepository orderRepository,
            SessionRepository sessionRepository,
            PaymentRecordRepository paymentRecordRepository,
            OperationalResourceRepository resourceRepository,
            TenantRepository tenantRepository,
            BranchRepository branchRepository) {
        this.orderRepository = orderRepository;
        this.sessionRepository = sessionRepository;
        this.paymentRecordRepository = paymentRecordRepository;
        this.resourceRepository = resourceRepository;
        this.tenantRepository = tenantRepository;
        this.branchRepository = branchRepository;
    }

    @Transactional(readOnly = true)
    public ReceiptData buildReceipt(TenantContext context, UUID orderId) {
        UUID tenantId = context.tenantId();
        Order order = orderRepository.findByIdAndTenantId(orderId, tenantId)
                .filter(candidate -> context.isBranchAccessible(candidate.getBranchId()))
                .orElseThrow(() -> new ResourceNotFoundException(ORDER_NOT_FOUND, ORDER_ENTITY, orderId));

        validatePrintableStatus(order);

        Tenant tenant = tenantRepository.findById(tenantId).orElse(null);
        Branch branch = branchRepository.findByIdAndTenantId(order.getBranchId(), tenantId).orElse(null);
        Map<UUID, String> resourceNames = new HashMap<>();

        String resourceName = resolveResourceName(tenantId, order.getResourceId(), resourceNames);
        List<Session> linkedSessions = loadLinkedSessions(tenantId, order);
        List<ReceiptSessionItem> sessionItems = linkedSessions.stream()
                .map(session -> toSessionItem(tenantId, session, resourceNames))
                .toList();
        List<ReceiptLineItem> lineItems = order.getItems().stream()
                .map(OrderReceiptService::toLineItem)
                .toList();

        ReceiptPaymentItem paymentItem = resolvePayment(tenantId, orderId);
        boolean completed = order.getStatus() == OrderStatus.COMPLETED;
        String receiptType = completed ? "OFFICIAL" : "PROVISIONAL";
        String prefix = completed ? "HD-" : "TT-";
        OffsetDateTime issuedAt = paymentItem != null ? paymentItem.recordedAt() : order.getUpdatedAt();
        BigDecimal beforeRounding = order.getSubtotal()
                .add(order.getTimeCharge())
                .add(order.getTaxAmount())
                .subtract(order.getDiscountAmount());

        return new ReceiptData(
                prefix + order.getOrderNumber(),
                receiptType,
                issuedAt,
                order.getId(),
                order.getOrderNumber(),
                order.getStatus(),
                tenant != null ? tenant.getName() : null,
                tenant != null && tenant.getIndustryType() != null ? tenant.getIndustryType().name() : null,
                branch != null ? branch.getName() : null,
                branch != null ? branch.getAddress() : null,
                branch != null ? branch.getPhone() : null,
                resourceName,
                lineItems,
                sessionItems,
                order.getSubtotal(),
                order.getTimeCharge(),
                order.getTaxAmount(),
                order.getDiscountAmount(),
                order.getTotalAmount(),
                order.payableAmount(),
                order.payableAmount().subtract(beforeRounding),
                paymentItem,
                order.getCreatedBy(),
                order.getCreatedAt(),
                order.getUpdatedAt()
        );
    }

    private static void validatePrintableStatus(Order order) {
        OrderStatus status = order.getStatus();
        if (status == OrderStatus.COMPLETED || status == OrderStatus.PENDING_PAYMENT) {
            return;
        }
        throw new IllegalStateTransitionException(
                "Chỉ hỗ trợ xuất hóa đơn cho đơn chờ thanh toán hoặc đã hoàn tất",
                ORDER_ENTITY,
                status.name(),
                "RECEIPT"
        );
    }

    private List<Session> loadLinkedSessions(UUID tenantId, Order order) {
        List<Session> sessions = sessionRepository.findByTenantIdAndOrderIdOrderByStartTimeAsc(tenantId, order.getId());
        if (!sessions.isEmpty() || order.getSessionId() == null) {
            return sessions;
        }
        return sessionRepository.findByIdAndTenantId(order.getSessionId(), tenantId)
                .map(List::of)
                .orElse(List.of());
    }

    private String resolveResourceName(UUID tenantId, UUID resourceId, Map<UUID, String> cache) {
        if (resourceId == null) {
            return null;
        }
        if (cache.containsKey(resourceId)) {
            return cache.get(resourceId);
        }
        String name = resourceRepository.findByIdAndTenantId(resourceId, tenantId)
                .map(OperationalResource::getName)
                .orElse(null);
        cache.put(resourceId, name);
        return name;
    }

    private ReceiptSessionItem toSessionItem(UUID tenantId, Session session, Map<UUID, String> cache) {
        return new ReceiptSessionItem(
                session.getId(),
                session.getResourceId(),
                resolveResourceName(tenantId, session.getResourceId(), cache),
                session.getStartTime(),
                session.getEndTime(),
                session.getDurationMinutes(),
                session.getTimeCharge()
        );
    }

    private static ReceiptLineItem toLineItem(OrderItem item) {
        return new ReceiptLineItem(
                item.getId(),
                item.getItemNameSnapshot(),
                item.getUnitPriceSnapshot(),
                item.getQuantity(),
                item.getTotalPrice()
        );
    }

    private ReceiptPaymentItem resolvePayment(UUID tenantId, UUID orderId) {
        Optional<PaymentRecord> paymentOpt = paymentRecordRepository.findByOrderId(orderId)
                .filter(payment -> tenantId.equals(payment.getTenantId()));
        if (paymentOpt.isEmpty()) {
            return null;
        }
        PaymentRecord payment = paymentOpt.get();
        return new ReceiptPaymentItem(
                payment.getId(),
                payment.getPaymentMethod().name(),
                payment.getPaymentStatus().name(),
                payment.getAmountPaid(),
                payment.getTransactionReference(),
                payment.getRecordedAt(),
                payment.getRecordedBy()
        );
    }

    public record ReceiptLineItem(
            UUID id,
            String itemName,
            BigDecimal unitPrice,
            int quantity,
            BigDecimal totalPrice
    ) { }

    public record ReceiptSessionItem(
            UUID sessionId,
            UUID resourceId,
            String resourceName,
            OffsetDateTime startTime,
            OffsetDateTime endTime,
            int durationMinutes,
            BigDecimal timeCharge
    ) { }

    public record ReceiptPaymentItem(
            UUID paymentId,
            String paymentMethod,
            String paymentStatus,
            BigDecimal amountPaid,
            String transactionReference,
            OffsetDateTime recordedAt,
            String recordedBy
    ) { }

    public record ReceiptData(
            String receiptNumber,
            String receiptType,
            OffsetDateTime issuedAt,
            UUID orderId,
            String orderNumber,
            OrderStatus orderStatus,
            String businessName,
            String industryType,
            String branchName,
            String branchAddress,
            String branchPhone,
            String resourceName,
            List<ReceiptLineItem> items,
            List<ReceiptSessionItem> sessions,
            BigDecimal subtotal,
            BigDecimal timeCharge,
            BigDecimal taxAmount,
            BigDecimal discountAmount,
            BigDecimal totalAmount,
            BigDecimal payableAmount,
            BigDecimal roundingAdjustment,
            ReceiptPaymentItem payment,
            String createdBy,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt
    ) { }
}
