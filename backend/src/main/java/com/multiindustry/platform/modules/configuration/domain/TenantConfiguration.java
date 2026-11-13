package com.multiindustry.platform.modules.configuration.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "tenant_configurations")
@Getter
@Setter
public class TenantConfiguration {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;
    @Column(nullable = false, length = 20)
    private String version;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "schema_data", columnDefinition = "jsonb", nullable = false)
    private String schemaData;
    @Column(nullable = false, length = 20)
    private String status = "DRAFT";
    @Column(name = "activated_at")
    private OffsetDateTime activatedAt;
    @Column(name = "activated_by", length = 100)
    private String activatedBy;
    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now(ZoneOffset.UTC);
}
