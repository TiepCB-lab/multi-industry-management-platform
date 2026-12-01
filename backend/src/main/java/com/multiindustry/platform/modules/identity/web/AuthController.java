package com.multiindustry.platform.modules.identity.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.common.security.AuthenticatedSessionService;
import com.multiindustry.platform.common.security.JwtTokenProvider;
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
    private final AuthenticatedSessionService sessions;
    private final JwtTokenProvider tokens;

    public AuthController(AuthService authService, AuthenticatedSessionService sessions, JwtTokenProvider tokens) {
        this.authService = authService;
        this.sessions = sessions;
        this.tokens = tokens;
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

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestHeader("Authorization") String authorization) {
        String token = authorization.substring("Bearer ".length()).trim();
        sessions.revoke(token, tokens.extractAllClaims(token));
        return ResponseEntity.noContent().build();
    }
}
