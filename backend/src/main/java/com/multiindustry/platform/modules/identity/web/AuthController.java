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
import com.multiindustry.platform.modules.identity.service.StaffAccountService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;

/**
 * Controller cung cấp REST API xác thực người dùng và hồ sơ phiên đăng nhập.
 */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final AuthenticatedSessionService sessions;
    private final JwtTokenProvider tokens;
    private final StaffAccountService staffAccounts;

    public AuthController(AuthService authService, AuthenticatedSessionService sessions, JwtTokenProvider tokens, StaffAccountService staffAccounts) {
        this.authService = authService;
        this.sessions = sessions;
        this.tokens = tokens;
        this.staffAccounts = staffAccounts;
    }

    /**
     * Endpoint đăng nhập công khai (Public)
     */
    @PostMapping("/login")
    @SecurityRequirements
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

    @PutMapping("/password")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody ChangePassword request) {
        TenantContext context = TenantContextHolder.getContext().orElseThrow(() -> new TenantAccessDeniedException("Yêu cầu chưa được xác thực"));
        staffAccounts.changePassword(context.tenantId(), context.userId(), request.currentPassword(), request.newPassword());
        return ResponseEntity.noContent().build();
    }

    public record ChangePassword(@NotBlank String currentPassword, @NotBlank String newPassword) { }
}
