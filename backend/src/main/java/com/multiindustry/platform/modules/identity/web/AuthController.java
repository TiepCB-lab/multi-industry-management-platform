package com.multiindustry.platform.modules.identity.web;

import com.multiindustry.platform.modules.identity.service.AuthService;
import org.springframework.web.bind.annotation.*;

/**
 * Controller cung cấp REST API xác thực người dùng.
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    // TODO: Định nghĩa POST /api/v1/auth/login (Public)
    // TODO: Định nghĩa GET /api/v1/auth/me (Authenticated)
}
