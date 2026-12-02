package com.multiindustry.platform.modules.tenant.service;

import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.modules.tenant.domain.Branch;
import com.multiindustry.platform.modules.tenant.dto.BranchRequest;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class BranchService {
    private final BranchRepository branches;
    private final UserRepository users;

    public BranchService(BranchRepository branches, UserRepository users) {
        this.branches = branches;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<Branch> list(UUID tenantId) {
        return branches.findAllByTenantId(tenantId);
    }

    @Transactional(readOnly = true)
    public Branch get(UUID tenantId, UUID id) {
        return branches.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy chi nhánh"));
    }

    public Branch create(UUID tenantId, UUID ownerId, BranchRequest request) {
        var owner = users.findByIdAndTenantId(ownerId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng"));
        checkCode(tenantId, request.code().trim(), null);
        Branch branch = new Branch();
        branch.setTenantId(tenantId);
        apply(branch, request);
        Branch created = branches.saveAndFlush(branch);
        owner.getBranchIds().add(created.getId());
        return created;
    }

    public Branch update(UUID tenantId, UUID id, BranchRequest request) {
        Branch branch = get(tenantId, id);
        checkCode(tenantId, request.code().trim(), id);
        apply(branch, request);
        return branches.saveAndFlush(branch);
    }

    private void checkCode(UUID tenantId, String code, UUID id) {
        boolean duplicate = branches.findByTenantIdAndCode(tenantId, code)
                .filter(branch -> !branch.getId().equals(id)).isPresent();
        if (duplicate) {
            throw new DuplicateCodeException("Mã chi nhánh đã tồn tại");
        }
    }

    private static void apply(Branch branch, BranchRequest request) {
        branch.setCode(request.code().trim());
        branch.setName(request.name().trim());
        branch.setAddress(request.address());
        branch.setPhone(request.phone());
        branch.setIsActive(request.isActive());
    }
}
