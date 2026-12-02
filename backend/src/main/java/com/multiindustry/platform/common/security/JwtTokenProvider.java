package com.multiindustry.platform.common.security;

import com.multiindustry.platform.modules.identity.domain.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.Collection;

/**
 * Thành phần chịu trách nhiệm tạo, phân tích và xác thực JSON Web Token (JJWT
 * 0.12.x).
 * Đính kèm thông tin cách ly đa người thuê (tenant_id) và phân quyền (roles,
 * branch_ids) vào payload.
 */
@Component
public class JwtTokenProvider {

    private final String secretKeyString;
    private final long expirationSeconds;

    public JwtTokenProvider(
            @Value("${jwt.secret:local_development_secret_change_before_deployment_256_bits_minimum}") String secretKeyString,
            @Value("${jwt.expiration-seconds:86400}") long expirationSeconds) {
        this.secretKeyString = secretKeyString;
        this.expirationSeconds = expirationSeconds;
    }

    private SecretKey getSigningKey() {
        byte[] keyBytes = secretKeyString.getBytes(StandardCharsets.UTF_8);
        return Keys.hmacShaKeyFor(keyBytes);
    }

    /**
     * Sinh JWT access token từ thực thể User.
     */
    public String generateToken(User user) {
        return generateToken(user, user.getBranchIds());
    }

    public String generateToken(User user, Collection<UUID> allowedBranches) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + expirationSeconds * 1000L);

        List<String> branchIdStrings = allowedBranches != null
                ? allowedBranches.stream().map(UUID::toString).toList()
                : List.of();
        List<String> rolesList = user.getRoles() != null
                ? new ArrayList<>(user.getRoles())
                : List.of();

        return Jwts.builder()
                .id(UUID.randomUUID().toString())
                .subject(user.getId().toString())
                .claim("username", user.getUsername())
                .claim("tenant_id", user.getTenantId().toString())
                .claim("full_name", user.getFullName())
                .claim("roles", rolesList)
                .claim("branch_ids", branchIdStrings)
                .claim("auth_version", user.getAuthVersion())
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(getSigningKey(), Jwts.SIG.HS256)
                .compact();
    }

    /**
     * Trích xuất toàn bộ Claims từ token.
     */
    public Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    /**
     * Kiểm tra tính hợp lệ và hạn dùng của token.
     */
    public boolean validateToken(String token) {
        try {
            Claims claims = extractAllClaims(token);
            return claims.getExpiration().after(new Date());
        } catch (JwtException | IllegalArgumentException _) {
            return false;
        }
    }

    public UUID extractUserId(String token) {
        return UUID.fromString(extractAllClaims(token).getSubject());
    }

    public String extractUsername(String token) {
        return extractAllClaims(token).get("username", String.class);
    }

    public UUID extractTenantId(String token) {
        String tenantIdStr = extractAllClaims(token).get("tenant_id", String.class);
        return tenantIdStr != null ? UUID.fromString(tenantIdStr) : null;
    }

    @SuppressWarnings("unchecked")
    public List<String> extractRoles(String token) {
        return extractAllClaims(token).get("roles", List.class);
    }

    @SuppressWarnings("unchecked")
    public List<UUID> extractBranchIds(String token) {
        List<String> branchStrings = extractAllClaims(token).get("branch_ids", List.class);
        if (branchStrings == null) {
            return List.of();
        }
        return branchStrings.stream().map(UUID::fromString).toList();
    }

    public long getExpirationSeconds() {
        return expirationSeconds;
    }
}
