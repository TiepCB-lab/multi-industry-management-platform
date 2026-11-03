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

    public Order createOrder(UUID tenantId, UUID branchId, UUID resourceId, UUID sessionId) {
        String orderNumber = "ORD-" + System.currentTimeMillis() + "-" + (int)(Math.random() * 1000);
        Order order = new Order(tenantId, branchId, orderNumber);
        order.setResourceId(resourceId);
        order.setSessionId(sessionId);
        order.setStatus(OrderStatus.OPEN);
        order.setSubtotal(BigDecimal.ZERO);
        order.setTimeCharge(BigDecimal.ZERO);
        order.setTaxAmount(BigDecimal.ZERO);
        order.setDiscountAmount(BigDecimal.ZERO);
        order.setTotalAmount(BigDecimal.ZERO);
        return orderRepository.save(order);
    }

    public Order updateTimeCharge(UUID orderId, BigDecimal timeCharge, UUID tenantId) {
        Order order = orderRepository.findByIdAndTenantId(orderId, tenantId)
                .orElseThrow(() -> new com.multiindustry.platform.common.exception.ResourceNotFoundException("Đơn hàng không tồn tại: " + orderId));
        order.setTimeCharge(timeCharge != null ? timeCharge : BigDecimal.ZERO);
        BigDecimal subtotal = order.getSubtotal() != null ? order.getSubtotal() : BigDecimal.ZERO;
        BigDecimal tax = order.getTaxAmount() != null ? order.getTaxAmount() : BigDecimal.ZERO;
        BigDecimal discount = order.getDiscountAmount() != null ? order.getDiscountAmount() : BigDecimal.ZERO;
        order.setTotalAmount(subtotal.add(order.getTimeCharge()).add(tax).subtract(discount));
        order.setStatus(OrderStatus.PENDING_PAYMENT);
        order.setUpdatedAt(java.time.OffsetDateTime.now());
        return orderRepository.save(order);
    }

    public void cancelOrderForSession(UUID orderId, UUID tenantId) {
        orderRepository.findByIdAndTenantId(orderId, tenantId).ifPresent(order -> {
            if (order.getStatus() == OrderStatus.OPEN || order.getStatus() == OrderStatus.PENDING_PAYMENT) {
                order.setStatus(OrderStatus.CANCELLED);
                order.setUpdatedAt(java.time.OffsetDateTime.now());
                orderRepository.save(order);
            }
        });
    }

    // TODO: Triển khai addItemToOrder(UUID orderId, UUID catalogItemId, int quantity, UUID tenantId)
    //       1. Kiểm tra trạng thái đơn hàng == OPEN
    //       2. Lấy thông tin snapshot mặt hàng từ catalogService
    //       3. Tạo OrderItem kèm giá snapshot
    //       4. Tính lại subtotal và totalAmount authoritative trên máy chủ
    // TODO: Triển khai updateItemQuantity(UUID orderId, UUID itemId, int quantity, UUID tenantId)
    // TODO: Triển khai removeItem(UUID orderId, UUID itemId, UUID tenantId)
    // TODO: Triển khai completeOrder(UUID orderId, UUID tenantId)
}
