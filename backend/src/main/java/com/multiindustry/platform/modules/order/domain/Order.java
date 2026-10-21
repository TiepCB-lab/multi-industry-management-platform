package com.multiindustry.platform.modules.order.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Thực thể Đơn hàng (Order) - Giao dịch thương mại chính của hệ thống.
 */
@Entity
@Table(name = "orders")
public class Order {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo tenantId (UUID, NOT NULL)
    // TODO: Khai báo branchId (UUID, NOT NULL)
    // TODO: Khai báo resourceId (UUID, NULLABLE nếu mang đi)
    // TODO: Khai báo sessionId (UUID, NULLABLE nếu F&B thông thường)
    // TODO: Khai báo orderNumber (VARCHAR 100, UNIQUE, NOT NULL)
    // TODO: Khai báo status (EnumType.STRING, DEFAULT OPEN)
    // TODO: Khai báo subtotal (NUMERIC 15,2, DEFAULT 0.00)
    // TODO: Khai báo timeCharge (NUMERIC 15,2, DEFAULT 0.00)
    // TODO: Khai báo taxAmount (NUMERIC 15,2, DEFAULT 0.00)
    // TODO: Khai báo discountAmount (NUMERIC 15,2, DEFAULT 0.00)
    // TODO: Khai báo totalAmount (NUMERIC 15,2, DEFAULT 0.00)
    // TODO: Khai báo @Version private Long version (Optimistic Locking)
    // TODO: Khai báo @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    //       private List<OrderItem> items = new ArrayList<>();
    // TODO: Khai báo các trường kiểm toán createdAt, createdBy, updatedAt, updatedBy
    // TODO: Khai báo các hàm getter, setter, constructor
}
