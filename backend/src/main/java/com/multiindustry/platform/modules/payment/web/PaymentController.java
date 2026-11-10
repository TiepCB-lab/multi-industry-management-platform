package com.multiindustry.platform.modules.payment.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.payment.domain.PaymentMethod;
import com.multiindustry.platform.modules.payment.domain.PaymentRecord;
import com.multiindustry.platform.modules.payment.domain.PaymentStatus;
import com.multiindustry.platform.modules.payment.service.PaymentService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/orders/{orderId}/payments")
public class PaymentController {
    private final PaymentService payments;

    public PaymentController(PaymentService payments) { this.payments = payments; }

    @PostMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER')")
    public PaymentResponse pay(@PathVariable UUID orderId,
            @RequestHeader(value = "Idempotency-Key", required = false) String key,
            @Valid @RequestBody PaymentRequest request) {
        TenantContext context = TenantContextHolder.getContext().filter(value -> value.tenantId() != null)
                .orElseThrow(() -> new TenantAccessDeniedException("Không xác định tenant"));
        PaymentService.PaymentResult result = payments.processPayment(context, orderId, key, request.paymentMethod(), request.amountPaid());
        PaymentRecord payment = result.payment();
        return new PaymentResponse(payment.getId(), payment.getOrderId(), payment.getPaymentMethod(), payment.getAmountPaid(),
                payment.getPaymentStatus(), payment.getTransactionReference(), payment.getRecordedAt(), OrderStatus.COMPLETED,
                result.resourceReleased());
    }

    public record PaymentRequest(@NotNull PaymentMethod paymentMethod,
            @NotNull @DecimalMin("0.00") @Digits(integer = 13, fraction = 2) BigDecimal amountPaid) { }
    public record PaymentResponse(UUID paymentId, UUID orderId, PaymentMethod paymentMethod, BigDecimal amountPaid,
            PaymentStatus paymentStatus, String transactionReference, OffsetDateTime recordedAt, OrderStatus orderStatus,
            boolean resourceReleased) { }
}
