package com.multiindustry.platform.common.security;

import com.multiindustry.platform.modules.identity.repository.UserRepository;
import io.jsonwebtoken.Claims;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthenticatedSessionService {
    private final UserRepository users;
    private final JdbcTemplate db;

    public AuthenticatedSessionService(UserRepository users, JdbcTemplate db) {
        this.users = users;
        this.db = db;
    }

    @Transactional(readOnly = true)
    public Optional<TenantContext> resolve(String token, Claims claims, UUID requestedBranch) {
        UUID userId;
        UUID tenantId;
        try {
            userId = UUID.fromString(claims.getSubject());
            tenantId = UUID.fromString(claims.get("tenant_id", String.class));
        } catch (IllegalArgumentException | NullPointerException _) {
            return Optional.empty();
        }
        Integer revoked = db.queryForObject("SELECT COUNT(*) FROM revoked_access_tokens WHERE token_hash = ?",
                Integer.class, hash(token));
        if (revoked == null || revoked != 0)
            return Optional.empty();
        Boolean activeTenant = db.queryForObject("SELECT EXISTS(SELECT 1 FROM tenants WHERE id = ? AND status = 'ACTIVE')", Boolean.class, tenantId);
        if (!Boolean.TRUE.equals(activeTenant)) return Optional.empty();
        return users.findByIdAndTenantId(userId, tenantId)
                .filter(user -> "ACTIVE".equalsIgnoreCase(user.getStatus()))
                .filter(user -> {
                    Object version = claims.get("auth_version");
                    return version == null ? user.getAuthVersion() == 0
                            : version instanceof Number number && number.longValue() == user.getAuthVersion();
                })
                .filter(user -> {
                    Boolean systemTenant = db.queryForObject("SELECT is_system FROM tenants WHERE id = ?", Boolean.class, tenantId);
                    return systemTenant != null && (!systemTenant || user.getRoles().contains("ROLE_SYSTEM_ADMIN") || user.getRoles().contains("SYSTEM_ADMIN"));
                })
                .map(user -> {
                    List<UUID> branches = users.findTenantBranchIds(userId, tenantId);
                    UUID branch = branches.isEmpty() ? null : branches.get(0);
                    if (requestedBranch != null && branches.contains(requestedBranch)) {
                        branch = requestedBranch;
                    }
                    return new TenantContext(tenantId, branches, branch, userId, user.getUsername(),
                            List.copyOf(user.getRoles()), user.isMustChangePassword());
                });
    }

    @Transactional
    public void revoke(String token, Claims claims) {
        db.update("DELETE FROM revoked_access_tokens WHERE expires_at < CURRENT_TIMESTAMP");
        OffsetDateTime expiresAt = OffsetDateTime.ofInstant(claims.getExpiration().toInstant(), ZoneOffset.UTC);
        db.update("INSERT INTO revoked_access_tokens(token_hash, expires_at) VALUES (?, ?) ON CONFLICT DO NOTHING",
                hash(token), expiresAt);
    }

    private static String hash(String token) {
        try {
            return HexFormat.of()
                    .formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
