package com.multiindustry.platform.common.domain;

import java.io.Serializable;
import java.util.UUID;

/**
 * Value Object đại diện cho phạm vi dữ liệu Tenant và Branch của người dùng hoặc giao dịch.
 */
public record TenantBranchScope(UUID tenantId, UUID branchId) implements Serializable {

    // TODO: Thêm validation tenantId không được null
    // TODO: Khai báo phương thức kiểm tra scope có thuộc chi nhánh cụ thể hasBranchScope()
}
