package com.multiindustry.platform.modules.catalog.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể Mặt hàng trong danh mục (Món ăn, đồ uống, dịch vụ).
 */
@Entity
@Table(name = "catalog_items")
public class CatalogItem {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo tenantId (UUID, NOT NULL)
    // TODO: Khai báo code (VARCHAR 50, NOT NULL)
    // TODO: Khai báo name (VARCHAR 255, NOT NULL)
    // TODO: Khai báo category (VARCHAR 100, NOT NULL)
    // TODO: Khai báo unit (VARCHAR 30, NOT NULL)
    // TODO: Khai báo basePrice (NUMERIC 15,2, NOT NULL)
    // TODO: Khai báo itemType (EnumType.STRING, DEFAULT PRODUCT)
    // TODO: Khai báo isActive (BOOLEAN, DEFAULT TRUE)
    // TODO: Khai báo các trường kiểm toán createdAt, updatedAt
    // TODO: Khai báo các hàm getter, setter, constructor
}
