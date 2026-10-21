package com.multiindustry.platform.modules.resource.web;

import com.multiindustry.platform.modules.resource.service.ResourceService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/**
 * Controller cung cấp REST API quản lý bàn/phòng và theo dõi trạng thái bàn trống.
 */
@RestController
@RequestMapping("/api/v1/resources")
public class ResourceController {

    private final ResourceService resourceService;

    public ResourceController(ResourceService resourceService) {
        this.resourceService = resourceService;
    }

    // TODO: Định nghĩa GET /api/v1/resources?branchId=... (Nhân viên, Thu ngân, Quản lý)
    // TODO: Định nghĩa POST /api/v1/resources (ROLE_BRANCH_MANAGER, ROLE_BUSINESS_OWNER)
    // TODO: Định nghĩa PUT /api/v1/resources/{id}/maintenance (ROLE_BRANCH_MANAGER)
}
