package com.multiindustry.platform.common.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Filter chặn mọi HTTP request để trích xuất Bearer JWT token, giải mã claims,
 * thiết lập TenantContext cho cách ly đa người thuê và SecurityContext cho
 * Spring Security RBAC.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String AUTHORIZATION_HEADER = "Authorization";
    private static final String BEARER_PREFIX = "Bearer ";
    private static final Set<String> PASSWORD_CHANGE_ALLOWED_PATHS = Set.of(
            "/api/v1/auth/me",
            "/api/v1/auth/password",
            "/api/v1/auth/logout");

    private final JwtTokenProvider jwtTokenProvider;
    private final AuthenticatedSessionService sessions;

    public JwtAuthenticationFilter(JwtTokenProvider jwtTokenProvider, AuthenticatedSessionService sessions) {
        this.jwtTokenProvider = jwtTokenProvider;
        this.sessions = sessions;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        try {
            String token = resolveToken(request);
            if (StringUtils.hasText(token) && jwtTokenProvider.validateToken(token)) {
                try {
                    AuthOutcome outcome = authenticateRequest(token, request);
                    if (outcome == AuthOutcome.INVALID_BRANCH) {
                        writeForbidden(response, null, "Chi nhánh không khả dụng hoặc bạn không có quyền truy cập.");
                        return;
                    }
                    if (outcome == AuthOutcome.PASSWORD_CHANGE_REQUIRED) {
                        writeForbidden(response, "PASSWORD_CHANGE_REQUIRED",
                                "Tài khoản cần đổi mật khẩu trước khi tiếp tục sử dụng hệ thống.");
                        return;
                    }
                } catch (JwtException | IllegalArgumentException _) {
                    // Invalid or expired tokens remain unauthenticated.
                }
            }
            filterChain.doFilter(request, response);
        } finally {
            // Đảm bảo giải phóng ThreadLocal tránh rò rỉ dữ liệu giữa các thread trong
            // connection pool
            TenantContextHolder.clear();
        }
    }

    private enum AuthOutcome {
        OK, INVALID_BRANCH, PASSWORD_CHANGE_REQUIRED
    }

    private void writeForbidden(HttpServletResponse response, String code, String detail) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType("application/problem+json");
        response.setCharacterEncoding("UTF-8");
        String codeField = code == null ? "" : "\"code\":\"" + code + "\",";
        response.getWriter().write("{\"status\":403," + codeField + "\"detail\":\"" + detail + "\"}");
    }

    private AuthOutcome authenticateRequest(String token, HttpServletRequest request) {
        Claims claims = jwtTokenProvider.extractAllClaims(token);
        var resolved = sessions.resolve(token, claims, null);
        if (resolved.isEmpty()) return AuthOutcome.OK;
        var context = resolved.get();
        if (context.mustChangePassword() && !PASSWORD_CHANGE_ALLOWED_PATHS.contains(request.getRequestURI())) {
            return AuthOutcome.PASSWORD_CHANGE_REQUIRED;
        }
        String header = request.getHeader("X-Branch-Id");
        UUID requestedBranch;
        try {
            requestedBranch = header == null ? null : UUID.fromString(header.trim());
        } catch (IllegalArgumentException _) {
            return AuthOutcome.INVALID_BRANCH;
        }
        if (requestedBranch != null) {
            if (!context.isBranchAccessible(requestedBranch)) return AuthOutcome.INVALID_BRANCH;
            context = new TenantContext(context.tenantId(), context.branchIds(), requestedBranch, context.userId(),
                    context.username(), context.roles(), context.mustChangePassword());
        }
        TenantContextHolder.setContext(context);
        setSecurityAuthentication(context.username(), context.roles(), request);
        return AuthOutcome.OK;
    }

    private void setSecurityAuthentication(String username, List<String> roles, HttpServletRequest request) {
        List<SimpleGrantedAuthority> authorities = roles.stream()
                .map(r -> new SimpleGrantedAuthority(r.startsWith("ROLE_") ? r : "ROLE_" + r))
                .toList();

        UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                username, null, authorities);
        authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }

    private String resolveToken(HttpServletRequest request) {
        String bearerToken = request.getHeader(AUTHORIZATION_HEADER);
        if (StringUtils.hasText(bearerToken) && bearerToken.startsWith(BEARER_PREFIX)) {
            return bearerToken.substring(BEARER_PREFIX.length()).trim();
        }
        return null;
    }
}
