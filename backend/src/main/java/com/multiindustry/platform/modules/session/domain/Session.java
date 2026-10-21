package com.multiindustry.platform.modules.session.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể Phiên chơi (Session) - Quản lý thời gian chiếm dụng tài nguyên Bi-a/Karaoke.
 * Bất biến: 1 tài nguyên chỉ có tối đa 1 phiên ACTIVE tại 1 thời điểm.
 */
@Entity
@Table(name = "sessions")
public class Session {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo tenantId (UUID, NOT NULL)
    // TODO: Khai báo branchId (UUID, NOT NULL)
    // TODO: Khai báo resourceId (UUID, NOT NULL)
    // TODO: Khai báo orderId (UUID, liên kết 1-1 với Order)
    // TODO: Khai báo pricingPolicyId (UUID, NOT NULL)
    // TODO: Khai báo pricingSnapshot (JSONB / TEXT lưu snapshot quy tắc giá)
    // TODO: Khai báo startTime (TIMESTAMPTZ, NOT NULL)
    // TODO: Khai báo endTime (TIMESTAMPTZ, NULLABLE)
    // TODO: Khai báo durationMinutes (INT, DEFAULT 0)
    // TODO: Khai báo timeCharge (NUMERIC 15,2, DEFAULT 0.00)
    // TODO: Khai báo status (EnumType.STRING, DEFAULT ACTIVE)
    // TODO: Khai báo các trường kiểm toán createdAt, updatedAt
    // TODO: Khai báo các hàm getter, setter, constructor
}
