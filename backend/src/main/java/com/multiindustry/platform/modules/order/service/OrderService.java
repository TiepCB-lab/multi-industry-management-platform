package com.multiindustry.platform.modules.order.service;

import com.multiindustry.platform.modules.catalog.service.CatalogService;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderItemRepository;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Service quản lý đơn hàng, thêm món kèm snapshot giá và tính toán tổng tiền authoritative.
 */
@Service
@Transactional
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final CatalogService catalogService;

    public OrderService(OrderRepository orderRepository, OrderItemRepository orderItemRepository, CatalogService catalogService) {
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.catalogService = catalogService;
    }

    // TODO: Triển khai createOrder(UUID tenantId, UUID branchId, UUID resourceId, UUID sessionId): Order
    // TODO: Triển khai addItemToOrder(UUID orderId, UUID catalogItemId, int quantity, UUID tenantId)
    //       1. Kiểm tra trạng thái đơn hàng == OPEN
    //       2. Lấy thông tin snapshot mặt hàng từ catalogService
    //       3. Tạo OrderItem kèm giá snapshot
    //       4. Tính lại subtotal và totalAmount authoritative trên máy chủ
    // TODO: Triển khai updateItemQuantity(UUID orderId, UUID itemId, int quantity, UUID tenantId)
    // TODO: Triển khai removeItem(UUID orderId, UUID itemId, UUID tenantId)
    // TODO: Triển khai updateTimeCharge(UUID orderId, BigDecimal timeCharge, UUID tenantId)
    // TODO: Triển khai completeOrder(UUID orderId, UUID tenantId)
}
