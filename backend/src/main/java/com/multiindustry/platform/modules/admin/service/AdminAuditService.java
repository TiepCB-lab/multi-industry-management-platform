package com.multiindustry.platform.modules.admin.service;

import com.multiindustry.platform.modules.admin.dto.AdminDtos.AuditLogEntry;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.PageResponse;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Slf4j
@Service
public class AdminAuditService {
    private static final String OUTCOME_SUCCESS = "SUCCESS";
    private static final Set<String> FORBIDDEN_KEY_FRAGMENTS = Set.of(
            "password", "passwd", "secret", "token", "hash", "authorization", "cookie", "credential");

    private static final String INSERT_AUDIT_SQL = """
            INSERT INTO admin_audit_logs (actor_user_id, actor_username, target_tenant_id, target_type, target_id, action, outcome, metadata)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb)
            """;

    private static final String COUNT_AUDIT_SQL = """
            SELECT count(*) FROM admin_audit_logs
            WHERE (CAST(:action AS varchar) IS NULL OR action = CAST(:action AS varchar))
              AND (CAST(:outcome AS varchar) IS NULL OR outcome = CAST(:outcome AS varchar))
              AND (CAST(:tenantId AS uuid) IS NULL OR target_tenant_id = CAST(:tenantId AS uuid))
            """;

    private static final String LIST_AUDIT_SQL = """
            SELECT id, actor_user_id, actor_username, target_tenant_id, target_type, target_id,
                   action, outcome, metadata::text AS metadata_text, created_at
            FROM admin_audit_logs
            WHERE (CAST(:action AS varchar) IS NULL OR action = CAST(:action AS varchar))
              AND (CAST(:outcome AS varchar) IS NULL OR outcome = CAST(:outcome AS varchar))
              AND (CAST(:tenantId AS uuid) IS NULL OR target_tenant_id = CAST(:tenantId AS uuid))
            ORDER BY created_at DESC, id ASC
            LIMIT :limit OFFSET :offset
            """;

    public record ActorRef(UUID userId, String username) {
    }

    public record TargetRef(UUID tenantId, String type, UUID id) {
    }

    private final JdbcTemplate db;
    private final NamedParameterJdbcTemplate namedDb;
    private final JsonMapper json = JsonMapper.builder().build();

    public AdminAuditService(JdbcTemplate db) {
        this.db = db;
        this.namedDb = new NamedParameterJdbcTemplate(db);
    }

    /**
     * Fail-closed: runs inside the caller's active write transaction so any audit failure rolls back the mutation.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordSuccess(ActorRef actor, TargetRef target, String action, Map<String, Object> metadata) {
        insert(actor, target, action, OUTCOME_SUCCESS, metadata);
    }

    /**
     * Runs in an independent transaction so failed/denied actions persist even when the outer transaction rolls back.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordOutcomeIndependent(ActorRef actor, TargetRef target, String action,
            String outcome, Map<String, Object> metadata) {
        try {
            insert(actor, target, action, outcome, metadata);
        } catch (RuntimeException ex) {
            log.error("Failed to persist independent admin audit record action={} outcome={}", action, outcome, ex);
        }
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditLogEntry> list(String action, String outcome, UUID tenantId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.clamp(size, 1, 100);
        String actionFilter = normalizeBlank(action);
        String rawOutcome = normalizeBlank(outcome);
        String outcomeFilter = rawOutcome == null ? null : rawOutcome.toUpperCase(Locale.ROOT);

        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("action", actionFilter, Types.VARCHAR)
                .addValue("outcome", outcomeFilter, Types.VARCHAR)
                .addValue("tenantId", tenantId == null ? null : tenantId.toString(), Types.VARCHAR)
                .addValue("limit", safeSize, Types.INTEGER)
                .addValue("offset", (long) safePage * safeSize, Types.BIGINT);

        Long total = namedDb.queryForObject(COUNT_AUDIT_SQL, params, Long.class);
        long totalElements = total == null ? 0L : total;
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);

        List<AuditLogEntry> items = namedDb.query(LIST_AUDIT_SQL, params, this::mapEntry);
        return new PageResponse<>(items, safePage, safeSize, totalElements, totalPages);
    }

    private void insert(ActorRef actor, TargetRef target, String action, String outcome, Map<String, Object> metadata) {
        String safeJson = json.writeValueAsString(sanitize(metadata));
        db.update(INSERT_AUDIT_SQL,
                actor != null ? actor.userId() : null,
                actor != null ? actor.username() : null,
                target.tenantId(),
                target.type(),
                target.id(),
                action,
                outcome,
                safeJson);
    }

    private static String normalizeBlank(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private Map<String, Object> sanitize(Map<String, Object> raw) {
        if (raw == null || raw.isEmpty()) {
            return Map.of();
        }
        Map<String, Object> clean = new LinkedHashMap<>();
        for (var entry : raw.entrySet()) {
            String key = entry.getKey();
            if (isAllowedEntry(key, entry.getValue())) {
                clean.put(key, sanitizeValue(entry.getValue()));
            }
        }
        return clean;
    }

    private static boolean isAllowedEntry(String key, Object value) {
        return key != null && value != null && !isForbiddenKey(key);
    }

    private static Object sanitizeValue(Object value) {
        if (value instanceof Number || value instanceof Boolean || value instanceof UUID) {
            return value;
        }
        String text = value.toString();
        return text.length() > 200 ? text.substring(0, 200) : text;
    }

    private static boolean isForbiddenKey(String key) {
        String lower = key.toLowerCase(Locale.ROOT);
        for (String fragment : FORBIDDEN_KEY_FRAGMENTS) {
            if (lower.contains(fragment)) {
                return true;
            }
        }
        return false;
    }

    private AuditLogEntry mapEntry(ResultSet rs, int rowNum) throws SQLException {
        return new AuditLogEntry(
                rs.getObject("id", UUID.class),
                rs.getObject("actor_user_id", UUID.class),
                rs.getString("actor_username"),
                rs.getObject("target_tenant_id", UUID.class),
                rs.getString("target_type"),
                rs.getObject("target_id", UUID.class),
                rs.getString("action"),
                rs.getString("outcome"),
                parseMetadata(rs.getString("metadata_text")),
                rs.getObject("created_at", OffsetDateTime.class));
    }

    private Map<String, Object> parseMetadata(String rawMeta) {
        if (rawMeta == null || rawMeta.isBlank()) {
            return Map.of();
        }
        try {
            return json.readValue(rawMeta, new TypeReference<Map<String, Object>>() {
            });
        } catch (RuntimeException ex) {
            log.warn("Failed to parse admin audit metadata JSON", ex);
            return Map.of();
        }
    }
}
