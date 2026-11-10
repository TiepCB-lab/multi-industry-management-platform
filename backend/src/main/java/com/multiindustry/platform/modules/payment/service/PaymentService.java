package com.multiindustry.platform.modules.payment.service;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.payment.domain.PaymentMethod;
import com.multiindustry.platform.modules.payment.domain.PaymentRecord;
import com.multiindustry.platform.modules.payment.domain.PaymentStatus;
import com.multiindustry.platform.modules.payment.repository.PaymentRecordRepository;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class PaymentService {
    private final PaymentRecordRepository payments;
    private final OrderRepository orders;
    private final OperationalResourceRepository resources;

    public PaymentService(PaymentRecordRepository payments, OrderRepository orders, OperationalResourceRepository resources) {
        this.payments = payments;
        this.orders = orders;
        this.resources = resources;
    }

    public PaymentResult processPayment(TenantContext context, UUID orderId, String key,
                                        PaymentMethod method, BigDecimal amount) {
        if (context == null || context.tenantId() == null) throw notFound();
        if (key == null || key.isBlank() || key.length() > 100 || method == null || amount == null
                || amount.signum() < 0 || amount.scale() > 2 || amount.precision() - amount.scale() > 13) {
            throw new BusinessRuleException("Thông tin thanh toán không hợp lệ");
        }

        // The order lock serializes retries and item changes on the same order.
        Order order = orders.findByIdAndTenantIdForUpdate(orderId, context.tenantId()).orElseThrow(PaymentService::notFound);
        if (!context.isBranchAccessible(order.getBranchId())) throw notFound();
        PaymentRecord previous = payments.findByTenantIdAndIdempotencyKey(context.tenantId(), key).orElse(null);
        if (previous != null) {
            if (previous.getPaymentStatus() != PaymentStatus.SUCCESS || !orderId.equals(previous.getOrderId()) || method != previous.getPaymentMethod()
                    || amount.compareTo(previous.getAmountPaid()) != 0) {
                throw new IllegalStateTransitionException("Idempotency-Key đã được dùng cho yêu cầu khác");
            }
            return new PaymentResult(previous, order.getResourceId() != null);
        }
        if (order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            throw new IllegalStateTransitionException("Đơn hàng không ở trạng thái chờ thanh toán");
        }
        if (amount.compareTo(order.getTotalAmount()) != 0) {
            throw new BusinessRuleException("Số tiền thanh toán phải bằng tổng tiền đơn hàng");
        }

        if (order.getResourceId() != null) {
            OperationalResource resource = resources.findByIdAndTenantIdForUpdate(order.getResourceId(), context.tenantId())
                    .orElseThrow(PaymentService::notFound);
            if (!order.getBranchId().equals(resource.getBranchId()) || resource.getStatus() != ResourceStatus.OCCUPIED
                    || !Objects.equals(resource.getCurrentSessionId(), order.getSessionId())) {
                throw new IllegalStateTransitionException("Bàn/phòng không còn thuộc đơn hàng này");
            }
            resource.release();
            resources.save(resource);
        }
        PaymentRecord payment = new PaymentRecord();
        payment.setTenantId(context.tenantId());
        payment.setOrderId(orderId);
        payment.setIdempotencyKey(key);
        payment.setPaymentMethod(method);
        payment.setAmountPaid(amount);
        payment.setTransactionReference("TXN-SIM-" + UUID.randomUUID());
        payment.setRecordedAt(OffsetDateTime.now(ZoneOffset.UTC));
        payment.setRecordedBy(context.username());
        order.setStatus(OrderStatus.COMPLETED);
        order.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        orders.save(order);
        return new PaymentResult(payments.saveAndFlush(payment), order.getResourceId() != null);
    }

    public record PaymentResult(PaymentRecord payment, boolean resourceReleased) { }

    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("Không tìm thấy đơn hàng hoặc bàn/phòng");
    }
}
