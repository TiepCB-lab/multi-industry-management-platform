package com.multiindustry.platform.modules.admin.dto;

import com.multiindustry.platform.modules.tenant.domain.IndustryType;
import com.multiindustry.platform.modules.tenant.domain.TenantStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class AdminDtos {
    private AdminDtos() {
    }

    public record PageResponse<T>(List<T> items, int page, int size, long totalElements, int totalPages) {
    }

    public record DashboardResponse(
            long totalTenants,
            long activeTenants,
            long suspendedTenants,
            long closedTenants,
            Map<String, Long> tenantsByIndustry,
            long totalOwners,
            long activeOwners,
            long inactiveOwners,
            long lockedOwners,
            long totalBranches,
            long activeBranches,
            long recentAuditCount24h) {
    }

    public record TenantSummary(
            UUID id,
            String code,
            String name,
            IndustryType industryType,
            TenantStatus status,
            OffsetDateTime createdAt,
            long branchCount,
            long ownerCount,
            String primaryOwnerUsername,
            String primaryOwnerFullName) {
    }

    public record OwnerSummary(
            UUID id,
            UUID tenantId,
            String tenantCode,
            String tenantName,
            String username,
            String fullName,
            String email,
            String status,
            boolean mustChangePassword,
            boolean locked,
            OffsetDateTime lockedUntil,
            OffsetDateTime createdAt) {
    }

    public record TenantDetail(
            UUID id,
            String code,
            String name,
            IndustryType industryType,
            TenantStatus status,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt,
            long branchCount,
            List<OwnerSummary> owners) {
    }

    public record ProvisionTenantRequest(
            @NotBlank String code,
            @NotBlank String name,
            @NotNull IndustryType industryType,
            @NotBlank String ownerFullName,
            @NotBlank String ownerUsername,
            String ownerEmail,
            @NotBlank String ownerPassword) {
    }

    public record ProvisionTenantResponse(TenantDetail tenant, OwnerSummary owner) {
    }

    public record UpdateTenantRequest(@NotBlank String name) {
    }

    public record CreateOwnerRequest(
            @NotBlank String fullName,
            @NotBlank String username,
            String email,
            @NotBlank String password) {
    }

    public record UpdateOwnerRequest(@NotBlank String fullName, String email) {
    }

    public record ResetOwnerPasswordRequest(@NotBlank String newPassword) {
    }

    public record AuditLogEntry(
            UUID id,
            UUID actorUserId,
            String actorUsername,
            UUID targetTenantId,
            String targetType,
            UUID targetId,
            String action,
            String outcome,
            Map<String, Object> metadata,
            OffsetDateTime createdAt) {
    }

    public record HealthResponse(
            String status,
            String databaseStatus,
            int appliedMigrations,
            String latestMigrationVersion,
            long uptimeSeconds,
            OffsetDateTime checkedAt) {
    }
}
