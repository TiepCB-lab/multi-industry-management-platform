package com.multiindustry.platform.modules.configuration.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể Chính sách giá (Pricing Policy) - Định nghĩa cách tính cước cho sản phẩm hoặc tài nguyên tính giờ.
 */
@Entity
@Table(name = "pricing_policies")
public class PricingPolicy {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo tenantId (UUID, NOT NULL)
    // TODO: Khai báo name (VARCHAR 100, NOT NULL)
    // TODO: Khai báo strategyType (EnumType.STRING, NOT NULL)
    // TODO: Khai báo unitDurationMinutes (INT, DEFAULT 60)
    // TODO: Khai báo minimumDurationMinutes (INT, DEFAULT 15)
    // TODO: Khai báo ratePerUnit (NUMERIC 15,2, NOT NULL)
    // TODO: Khai báo roundingMode (EnumType.STRING, DEFAULT CEILING)
    // TODO: Khai báo isActive (BOOLEAN, DEFAULT TRUE)
    // TODO: Khai báo các trường kiểm toán createdAt, updatedAt
    // TODO: Khai báo các hàm getter, setter, constructor
}
