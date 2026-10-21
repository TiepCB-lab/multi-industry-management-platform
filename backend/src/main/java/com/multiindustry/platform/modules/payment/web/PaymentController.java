package com.multiindustry.platform.modules.payment.web;

import com.multiindustry.platform.modules.payment.service.PaymentService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/**
 * Controller cung cấp REST API ghi nhận thanh toán mô phỏng cho đơn hàng.
 */
@RestController
@RequestMapping("/api/v1/orders/{orderId}/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    // TODO: Định nghĩa POST /api/v1/orders/{orderId}/payments
    //       - Bắt buộc Header Idempotency-Key
    //       - Quyền: ROLE_CASHIER, ROLE_BRANCH_MANAGER
}
