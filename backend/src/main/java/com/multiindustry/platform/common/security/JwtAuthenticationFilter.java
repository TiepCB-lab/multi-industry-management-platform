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
                    authenticateRequest(token, request);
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

    private void authenticateRequest(String token, HttpServletRequest request) {
        Claims claims = jwtTokenProvider.extractAllClaims(token);

        UUID requestedBranch = null;
        try {
            String header = request.getHeader("X-Branch-Id");
            if (StringUtils.hasText(header)) requestedBranch = UUID.fromString(header.trim());
        } catch (IllegalArgumentException _) {
            // Invalid headers do not grant branch access.
        }
        sessions.resolve(token, claims, requestedBranch).ifPresent(context -> {
            TenantContextHolder.setContext(context);
            setSecurityAuthentication(context.username(), context.roles(), request);
        });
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
