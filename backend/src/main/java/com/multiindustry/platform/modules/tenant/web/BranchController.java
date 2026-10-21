package com.multiindustry.platform.modules.tenant.web;

import com.multiindustry.platform.modules.tenant.service.BranchService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Controller cung cấp REST API quản lý Chi nhánh (Branch).
 */
@RestController
@RequestMapping("/api/v1/branches")
public class BranchController {

    private final BranchService branchService;

    public BranchController(BranchService branchService) {
        this.branchService = branchService;
    }

    // TODO: Định nghĩa GET /api/v1/branches (ROLE_BUSINESS_OWNER, ROLE_BRANCH_MANAGER)
    // TODO: Định nghĩa POST /api/v1/branches (ROLE_BUSINESS_OWNER)
    // TODO: Định nghĩa PUT /api/v1/branches/{id} (ROLE_BUSINESS_OWNER)
}
