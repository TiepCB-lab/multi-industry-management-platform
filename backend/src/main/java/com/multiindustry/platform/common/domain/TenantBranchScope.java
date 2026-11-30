package com.multiindustry.platform.common.domain;

import java.io.Serializable;
import java.util.UUID;
import java.util.Objects;

/**
 * Value Object đại diện cho phạm vi dữ liệu Tenant và Branch của người dùng hoặc giao dịch.
 */
public record TenantBranchScope(UUID tenantId, UUID branchId) implements Serializable {

    public TenantBranchScope {
        Objects.requireNonNull(tenantId, "tenantId is required");
    }

    public boolean hasBranchScope(UUID branchId) {
        return branchId != null && branchId.equals(this.branchId);
    }
}
