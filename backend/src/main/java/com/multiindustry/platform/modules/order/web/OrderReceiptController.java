package com.multiindustry.platform.modules.order.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.order.service.OrderReceiptService;
import com.multiindustry.platform.modules.order.service.OrderReceiptService.ReceiptData;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST Controller cung cấp dữ liệu hóa đơn thanh toán / phiếu tạm tính cho đơn hàng.
 */
@RestController
@RequestMapping("/api/v1/orders")
@PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
public class OrderReceiptController {

    private final OrderReceiptService receiptService;

    public OrderReceiptController(OrderReceiptService receiptService) {
        this.receiptService = receiptService;
    }

    @GetMapping("/{id}/receipt")
    public ReceiptData getReceipt(@PathVariable UUID id) {
        TenantContext context = TenantContextHolder.getContext()
                .filter(value -> value.tenantId() != null)
                .orElseThrow(() -> new TenantAccessDeniedException("Không xác định tenant"));
        return receiptService.buildReceipt(context, id);
    }
}
