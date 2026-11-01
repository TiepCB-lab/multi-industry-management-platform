package com.multiindustry.platform.common.security;

import io.jsonwebtoken.Claims;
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

    public JwtAuthenticationFilter(JwtTokenProvider jwtTokenProvider) {
        this.jwtTokenProvider = jwtTokenProvider;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        try {
            String token = resolveToken(request);
            if (StringUtils.hasText(token) && jwtTokenProvider.validateToken(token)) {
                authenticateRequest(token, request);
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

        TenantContext tenantContext = buildTenantContext(claims, request);
        TenantContextHolder.setContext(tenantContext);

        setSecurityAuthentication(claims.get("username", String.class), tenantContext.roles(), request);
    }

    private TenantContext buildTenantContext(Claims claims, HttpServletRequest request) {
        UUID userId = UUID.fromString(claims.getSubject());
        String username = claims.get("username", String.class);
        String tenantIdStr = claims.get("tenant_id", String.class);
        UUID tenantId = tenantIdStr != null ? UUID.fromString(tenantIdStr) : null;

        List<String> roles = extractRoles(claims);
        List<UUID> branchIds = extractBranchIds(claims);
        UUID currentBranchId = resolveCurrentBranchId(request.getHeader("X-Branch-Id"), branchIds);

        return new TenantContext(tenantId, branchIds, currentBranchId, userId, username, roles);
    }

    @SuppressWarnings("unchecked")
    private List<String> extractRoles(Claims claims) {
        List<String> roles = claims.get("roles", List.class);
        return roles != null ? roles : List.of();
    }

    @SuppressWarnings("unchecked")
    private List<UUID> extractBranchIds(Claims claims) {
        List<String> branchStrings = claims.get("branch_ids", List.class);
        if (branchStrings == null) {
            return List.of();
        }
        return branchStrings.stream().map(UUID::fromString).toList();
    }

    private UUID resolveCurrentBranchId(String branchHeader, List<UUID> allowedBranchIds) {
        if (StringUtils.hasText(branchHeader)) {
            try {
                UUID requested = UUID.fromString(branchHeader.trim());
                if (allowedBranchIds.contains(requested)) {
                    return requested;
                }
            } catch (IllegalArgumentException _) {
                // Sử dụng unnamed variable '_' của Java 22+ khi không dùng đến exception
            }
        }
        return allowedBranchIds.isEmpty() ? null : allowedBranchIds.get(0);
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