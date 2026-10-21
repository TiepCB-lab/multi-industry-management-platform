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
        List<String> roles
) implements Serializable {

    // TODO: Bổ sung phương thức hasRole(String role)
    // TODO: Bổ sung phương thức isBranchAccessible(UUID branchId)
}
