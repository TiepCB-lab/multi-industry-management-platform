package com.multiindustry.platform.modules.tenant.service;

import com.multiindustry.platform.modules.tenant.domain.Branch;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Service xử lý nghiệp vụ quản lý Chi nhánh (Branch).
 */
@Service
@Transactional
public class BranchService {

    private final BranchRepository branchRepository;

    public BranchService(BranchRepository branchRepository) {
        this.branchRepository = branchRepository;
    }

    // TODO: Triển khai getBranchesByTenant(UUID tenantId)
    // TODO: Triển khai createBranch(UUID tenantId, CreateBranchDto dto)
    // TODO: Triển khai updateBranch(UUID tenantId, UUID branchId, UpdateBranchDto dto)
}
