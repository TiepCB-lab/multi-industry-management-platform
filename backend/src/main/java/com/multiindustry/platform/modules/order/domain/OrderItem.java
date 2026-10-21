package com.multiindustry.platform.modules.order.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể Dòng hàng trong đơn (OrderItem) - Lưu vết snapshot giá lịch sử tại thời điểm gọi.
 */
@Entity
@Table(name = "order_items")
public class OrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "order_id") private Order order;
    // TODO: Khai báo catalogItemId (UUID, NOT NULL)
    // TODO: Khai báo itemCodeSnapshot (VARCHAR 50, NOT NULL)
    // TODO: Khai báo itemNameSnapshot (VARCHAR 255, NOT NULL)
    // TODO: Khai báo unitPriceSnapshot (NUMERIC 15,2, NOT NULL)
    // TODO: Khai báo quantity (INT, NOT NULL, CHECK > 0)
    // TODO: Khai báo totalPrice (NUMERIC 15,2, NOT NULL)
    // TODO: Khai báo createdAt (TIMESTAMPTZ, NOT NULL)
    // TODO: Khai báo các hàm getter, setter, constructor
}
