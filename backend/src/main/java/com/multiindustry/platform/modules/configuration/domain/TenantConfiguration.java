package com.multiindustry.platform.modules.configuration.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Thực thể lưu trữ cấu hình runtime và ma trận FSM của Tenant theo phiên bản (Versioning).
 */
@Entity
@Table(name = "tenant_configurations")
public class TenantConfiguration {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo tenantId (UUID, NOT NULL)
    // TODO: Khai báo version (VARCHAR 20, vd "v1.0.0")
    // TODO: Khai báo schemaData (JSONB / TEXT lưu trữ enabledModules, resourceTypes, fsmRules)
    // TODO: Khai báo status (VARCHAR 20: DRAFT, ACTIVE, ARCHIVED)
    // TODO: Khai báo activatedAt (TIMESTAMPTZ)
    // TODO: Khai báo activatedBy (VARCHAR 100)
    // TODO: Khai báo các hàm getter, setter, constructor
}
