package com.multiindustry.platform.modules.tenant.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể Doanh nghiệp (Tenant) - Đơn vị ranh giới cách ly dữ liệu cao nhất.
 */
@Entity
@Table(name = "tenants")
public class Tenant {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo trường code (VARCHAR 50, UNIQUE, NOT NULL)
    // TODO: Khai báo trường name (VARCHAR 255, NOT NULL)
    // TODO: Khai báo trường industryType (EnumType.STRING)
    // TODO: Khai báo trường status (EnumType.STRING, DEFAULT ACTIVE)
    // TODO: Khai báo các trường kiểm toán: createdAt, createdBy, updatedAt, updatedBy
    // TODO: Khai báo các hàm getter, setter, constructor
}
