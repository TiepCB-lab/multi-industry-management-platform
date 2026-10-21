package com.multiindustry.platform.modules.payment.service;

import com.multiindustry.platform.modules.order.service.OrderService;
import com.multiindustry.platform.modules.payment.domain.PaymentMethod;
import com.multiindustry.platform.modules.payment.domain.PaymentRecord;
import com.multiindustry.platform.modules.payment.repository.PaymentRecordRepository;
import com.multiindustry.platform.modules.resource.service.ResourceService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Service xử lý thanh toán mô phỏng, bảo vệ tính lũy thừa qua Idempotency-Key và tự động giải phóng bàn.
 */
@Service
@Transactional
public class PaymentService {

    private final PaymentRecordRepository paymentRepository;
    private final OrderService orderService;
    private final ResourceService resourceService;

    public PaymentService(PaymentRecordRepository paymentRepository, OrderService orderService, ResourceService resourceService) {
        this.paymentRepository = paymentRepository;
        this.orderService = orderService;
        this.resourceService = resourceService;
    }

    // TODO: Triển khai processPayment(UUID orderId, UUID tenantId, String idempotencyKey, PaymentMethod method, BigDecimal amount)
    //       1. Kiểm tra idempotencyKey -> nếu đã tồn tại, trả về bản ghi thanh toán cũ
    //       2. Khóa Order bằng findByIdAndTenantIdForUpdate
    //       3. Kiểm tra số tiền amount >= order.totalAmount
    //       4. Tạo bản ghi PaymentRecord (SUCCESS)
    //       5. Chuyển Order sang COMPLETED qua orderService
    //       6. Nếu order có resourceId, giải phóng bàn về AVAILABLE qua resourceService
}
