package com.multiindustry.platform.modules.order.repository;

import com.multiindustry.platform.modules.order.domain.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository truy vấn các dòng hàng trong đơn.
 */
@Repository
public interface OrderItemRepository extends JpaRepository<OrderItem, UUID> {

    // TODO: Khai báo findAllByOrderId(UUID orderId): List<OrderItem>
}
