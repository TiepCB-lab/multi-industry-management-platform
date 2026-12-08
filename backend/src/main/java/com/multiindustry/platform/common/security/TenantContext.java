package com.multiindustry.platform.common.security;

import java.io.Serializable;
import java.util.List;
import java.util.UUID;

/**
 * Ngữ cảnh Tenant chứa định danh của Doanh nghiệp, Chi nhánh và Người dùng đang thực hiện request.
 */
public record TenantContext(
        UUID tenantId,
        List<UUID> branchIds,
        UUID currentBranchId,
        UUID userId,
        String username,
        List<String> roles,
        boolean mustChangePassword
) implements Serializable {

    public TenantContext(UUID tenantId, List<UUID> branchIds, UUID currentBranchId,
            UUID userId, String username, List<String> roles) {
        this(tenantId, branchIds, currentBranchId, userId, username, roles, false);
    }

    public boolean hasRole(String role) {
        return roles != null && roles.contains(role);
    }

    public boolean isBranchAccessible(UUID branchId) {
        if (branchId == null) {
            return false;
        }
        return branchIds != null && branchIds.contains(branchId);
    }
}
