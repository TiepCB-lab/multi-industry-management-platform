package com.multiindustry.platform.modules.tenant.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể Chi nhánh (Branch) - Đơn vị vận hành vật lý trực thuộc Tenant.
 */
@Entity
@Table(name = "branches")
public class Branch {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo trường tenantId (UUID, NOT NULL)
    // TODO: Khai báo trường code (VARCHAR 50, NOT NULL)
    // TODO: Khai báo trường name (VARCHAR 255, NOT NULL)
    // TODO: Khai báo trường address (TEXT)
    // TODO: Khai báo trường phone (VARCHAR 20)
    // TODO: Khai báo trường isActive (BOOLEAN, DEFAULT TRUE)
    // TODO: Khai báo các trường kiểm toán createdAt, updatedAt
    // TODO: Khai báo các hàm getter, setter, constructor
}
