package com.multiindustry.platform.modules.order.web;

import com.multiindustry.platform.modules.order.service.OrderService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/**
 * Controller cung cấp REST API tạo đơn hàng, gọi món, cập nhật số lượng món.
 */
@RestController
@RequestMapping("/api/v1/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    // TODO: Định nghĩa POST /api/v1/orders (Tạo đơn hàng F&B)
    // TODO: Định nghĩa GET /api/v1/orders/{id} (Xem chi tiết đơn hàng)
    // TODO: Định nghĩa POST /api/v1/orders/{id}/items (Thêm món vào đơn)
    // TODO: Định nghĩa PUT /api/v1/orders/{id}/items/{itemId} (Cập nhật số lượng)
    // TODO: Định nghĩa DELETE /api/v1/orders/{id}/items/{itemId} (Hủy món)
}
