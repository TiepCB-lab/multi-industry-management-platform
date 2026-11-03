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

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "strategy_type", nullable = false, length = 50)
    private PricingStrategyType strategyType = PricingStrategyType.TIME_BASED;

    @Column(name = "unit_duration_minutes", nullable = false)
    private int unitDurationMinutes = 60;

    @Column(name = "minimum_duration_minutes", nullable = false)
    private int minimumDurationMinutes = 15;

    @Column(name = "rate_per_unit", nullable = false, precision = 15, scale = 2)
    private BigDecimal ratePerUnit = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "rounding_mode", nullable = false, length = 20)
    private RoundingModeType roundingMode = RoundingModeType.CEILING;

    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt = OffsetDateTime.now();

    public PricingPolicy() {
    }

    public PricingPolicy(UUID tenantId, String name, PricingStrategyType strategyType, BigDecimal ratePerUnit) {
        this.tenantId = tenantId;
        this.name = name;
        this.strategyType = strategyType;
        this.ratePerUnit = ratePerUnit;
        this.createdAt = OffsetDateTime.now();
        this.updatedAt = OffsetDateTime.now();
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public UUID getTenantId() {
        return tenantId;
    }

    public void setTenantId(UUID tenantId) {
        this.tenantId = tenantId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public PricingStrategyType getStrategyType() {
        return strategyType;
    }

    public void setStrategyType(PricingStrategyType strategyType) {
        this.strategyType = strategyType;
    }

    public int getUnitDurationMinutes() {
        return unitDurationMinutes;
    }

    public void setUnitDurationMinutes(int unitDurationMinutes) {
        this.unitDurationMinutes = unitDurationMinutes;
    }

    public int getMinimumDurationMinutes() {
        return minimumDurationMinutes;
    }

    public void setMinimumDurationMinutes(int minimumDurationMinutes) {
        this.minimumDurationMinutes = minimumDurationMinutes;
    }

    public BigDecimal getRatePerUnit() {
        return ratePerUnit;
    }

    public void setRatePerUnit(BigDecimal ratePerUnit) {
        this.ratePerUnit = ratePerUnit;
    }

    public RoundingModeType getRoundingMode() {
        return roundingMode;
    }

    public void setRoundingMode(RoundingModeType roundingMode) {
        this.roundingMode = roundingMode;
    }

    public boolean isActive() {
        return isActive;
    }

    public void setActive(boolean active) {
        isActive = active;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(OffsetDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(OffsetDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }
}
