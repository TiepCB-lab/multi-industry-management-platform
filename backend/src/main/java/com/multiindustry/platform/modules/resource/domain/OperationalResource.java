package com.multiindustry.platform.modules.resource.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể Tài nguyên vận hành (Bàn ăn, Bàn Bi-a, Phòng Karaoke).
 */
@Entity
@Table(name = "operational_resources")
public class OperationalResource {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo tenantId (UUID, NOT NULL)
    // TODO: Khai báo branchId (UUID, NOT NULL)
    // TODO: Khai báo code (VARCHAR 50, NOT NULL)
    // TODO: Khai báo name (VARCHAR 100, NOT NULL)
    // TODO: Khai báo resourceType (EnumType.STRING, NOT NULL)
    // TODO: Khai báo capacity (INT, DEFAULT 4)
    // TODO: Khai báo status (EnumType.STRING, DEFAULT AVAILABLE)
    // TODO: Khai báo pricingPolicyId (UUID, NULLABLE)
    // TODO: Khai báo currentSessionId (UUID, NULLABLE)
    // TODO: Khai báo @Version private Long version (Optimistic Locking)
    // TODO: Khai báo các trường kiểm toán createdAt, updatedAt
    // TODO: Khai báo các hàm nghiệp vụ: occupy(UUID sessionId), release()
    // TODO: Khai báo các hàm getter, setter, constructor
}
