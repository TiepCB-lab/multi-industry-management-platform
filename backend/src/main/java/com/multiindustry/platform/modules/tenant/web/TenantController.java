package com.multiindustry.platform.modules.tenant.web;

import com.multiindustry.platform.modules.tenant.service.TenantService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Controller cung cấp REST API quản trị Doanh nghiệp (Tenant).
 */
@RestController
@RequestMapping("/api/v1/tenants")
public class TenantController {

    private final TenantService tenantService;

    public TenantController(TenantService tenantService) {
        this.tenantService = tenantService;
    }

    // TODO: Định nghĩa POST /api/v1/tenants (ROLE_SYSTEM_ADMIN)
    // TODO: Định nghĩa GET /api/v1/tenants/{id} (ROLE_SYSTEM_ADMIN, ROLE_BUSINESS_OWNER)
    // TODO: Định nghĩa PUT /api/v1/tenants/{id}/status (ROLE_SYSTEM_ADMIN)
}
