package com.multiindustry.platform.modules.identity.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.identity.dto.LoginRequest;
import com.multiindustry.platform.modules.identity.dto.LoginResponse;
import com.multiindustry.platform.modules.identity.dto.UserProfileResponse;
import com.multiindustry.platform.modules.identity.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * Controller cung cấp REST API xác thực người dùng và hồ sơ phiên đăng nhập.
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    /**
     * Endpoint đăng nhập công khai (Public)
     */
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        LoginResponse response = authService.login(request);
        return ResponseEntity.ok(response);
    }

    /**
     * Endpoint lấy thông tin profile của tài khoản hiện tại (Yêu cầu Token)
     */
    @GetMapping("/me")
    public ResponseEntity<UserProfileResponse> getCurrentUser() {
        TenantContext context = TenantContextHolder.getContext()
                .orElseThrow(() -> new TenantAccessDeniedException("Yêu cầu chưa được xác thực"));

        UserProfileResponse response = authService.getCurrentUserProfile(context.userId(), context.tenantId());
        return ResponseEntity.ok(response);
    }
}
