package com.multiindustry.platform.modules.configuration.web;

import com.multiindustry.platform.modules.configuration.service.ConfigurationService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Controller cung cấp REST API cấu hình mẫu ngành và kích hoạt cấu hình runtime.
 */
@RestController
@RequestMapping("/api/v1/configurations")
public class ConfigurationController {

    private final ConfigurationService configurationService;

    public ConfigurationController(ConfigurationService configurationService) {
        this.configurationService = configurationService;
    }

    // TODO: Định nghĩa GET /api/v1/configurations/active (ROLE_BUSINESS_OWNER, ROLE_BRANCH_MANAGER)
    // TODO: Định nghĩa POST /api/v1/configurations/activate (ROLE_BUSINESS_OWNER)
    // TODO: Định nghĩa POST /api/v1/configurations/rollback (ROLE_BUSINESS_OWNER)
}
