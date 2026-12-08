package com.multiindustry.platform.modules.identity.web;

import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('SYSTEM_ADMIN')")
public class AdminContextController {
    @GetMapping("/context")
    public Map<String, String> context() {
        return Map.of("scope", "PLATFORM");
    }
}
