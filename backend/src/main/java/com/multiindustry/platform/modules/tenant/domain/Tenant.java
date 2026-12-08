package com.multiindustry.platform.modules.tenant.domain;

import com.multiindustry.platform.common.domain.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

/**
 * Thực thể Doanh nghiệp (Tenant) - Đơn vị ranh giới cách ly dữ liệu cao nhất.
 */
@Entity
@Table(name = "tenants")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Tenant extends BaseEntity {

    @Column(length = 50, nullable = false, unique = true)
    private String code;

    @Column(length = 255, nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "industry_type", length = 50, nullable = false)
    private IndustryType industryType;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 20, nullable = false)
    @Builder.Default
    private TenantStatus status = TenantStatus.ACTIVE;

    @Column(name = "is_system", nullable = false)
    private boolean system;

}
