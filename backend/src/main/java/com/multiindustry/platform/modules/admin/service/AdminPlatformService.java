package com.multiindustry.platform.modules.admin.service;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.CreateOwnerRequest;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.DashboardResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.HealthResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.OwnerSummary;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.PageResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.ProvisionTenantRequest;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.ProvisionTenantResponse;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.ResetOwnerPasswordRequest;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.TenantDetail;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.TenantSummary;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.UpdateOwnerRequest;
import com.multiindustry.platform.modules.admin.dto.AdminDtos.UpdateTenantRequest;
import com.multiindustry.platform.modules.admin.service.AdminAuditService.ActorRef;
import com.multiindustry.platform.modules.admin.service.AdminAuditService.TargetRef;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import com.multiindustry.platform.modules.tenant.domain.IndustryType;
import com.multiindustry.platform.modules.tenant.domain.Tenant;
import com.multiindustry.platform.modules.tenant.domain.TenantStatus;
import com.multiindustry.platform.modules.tenant.repository.TenantRepository;
import com.multiindustry.platform.modules.tenant.service.TenantService;
import java.lang.management.ManagementFactory;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class AdminPlatformService {
    private static final String ROLE_BUSINESS_OWNER = "ROLE_BUSINESS_OWNER";
    private static final String STATUS_ACTIVE = "ACTIVE";
    private static final String STATUS_INACTIVE = "INACTIVE";
    private static final String TARGET_TENANT = "TENANT";
    private static final String TARGET_OWNER = "OWNER";
    private static final String TENANT_NOT_FOUND = "Không tìm thấy doanh nghiệp";
    private static final String OWNER_NOT_FOUND = "Không tìm thấy tài khoản chủ doanh nghiệp";
    private static final String INVALID_OWNER_NAME = "Họ tên chủ doanh nghiệp không hợp lệ";
    private static final String INVALID_TENANT_NAME = "Tên doanh nghiệp không hợp lệ";
    private static final String DUPLICATE_USERNAME = "Tên đăng nhập đã tồn tại";
    private static final String META_TENANT_CODE = "tenantCode";
    private static final String META_OWNER_USERNAME = "ownerUsername";
    private static final String META_STATUS = "status";
    private static final Pattern CODE_PATTERN = Pattern.compile("^[A-Za-z0-9._-]{2,50}$");
    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[A-Za-z0-9._-]{3,100}$");

    private static final String COUNT_TOTAL_OWNERS_SQL = """
            SELECT count(DISTINCT u.id) FROM users u
            JOIN tenants t ON t.id = u.tenant_id
            JOIN user_roles r ON r.user_id = u.id
            WHERE NOT t.is_system AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER')
            """;

    private static final String COUNT_ACTIVE_OWNERS_SQL = """
            SELECT count(DISTINCT u.id) FROM users u
            JOIN tenants t ON t.id = u.tenant_id
            JOIN user_roles r ON r.user_id = u.id
            WHERE NOT t.is_system AND UPPER(u.status) = 'ACTIVE'
              AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER')
            """;

    private static final String COUNT_LOCKED_OWNERS_SQL = """
            SELECT count(DISTINCT u.id) FROM users u
            JOIN tenants t ON t.id = u.tenant_id
            JOIN user_roles r ON r.user_id = u.id
            WHERE NOT t.is_system AND u.locked_until IS NOT NULL AND u.locked_until > CURRENT_TIMESTAMP
              AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER')
            """;

    private static final String COUNT_TENANTS_SQL = """
            SELECT count(*) FROM tenants t
            WHERE NOT t.is_system
              AND (CAST(:search AS varchar) IS NULL OR LOWER(t.code) LIKE CAST(:search AS varchar) OR LOWER(t.name) LIKE CAST(:search AS varchar))
              AND (CAST(:industry AS varchar) IS NULL OR t.industry_type = CAST(:industry AS varchar))
              AND (CAST(:status AS varchar) IS NULL OR t.status = CAST(:status AS varchar))
            """;

    private static final String LIST_TENANTS_SQL = """
            SELECT t.id, t.code, t.name, t.industry_type, t.status, t.created_at,
                   (SELECT count(*) FROM branches b WHERE b.tenant_id = t.id) AS branch_count,
                   (SELECT count(DISTINCT u.id) FROM users u JOIN user_roles r ON r.user_id = u.id
                    WHERE u.tenant_id = t.id AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER')
                   ) AS owner_count,
                   (SELECT u.username FROM users u JOIN user_roles r ON r.user_id = u.id
                    WHERE u.tenant_id = t.id AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER')
                    ORDER BY u.created_at ASC, u.id ASC LIMIT 1) AS owner_username,
                   (SELECT u.full_name FROM users u JOIN user_roles r ON r.user_id = u.id
                    WHERE u.tenant_id = t.id AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER')
                    ORDER BY u.created_at ASC, u.id ASC LIMIT 1) AS owner_full_name
            FROM tenants t
            WHERE NOT t.is_system
              AND (CAST(:search AS varchar) IS NULL OR LOWER(t.code) LIKE CAST(:search AS varchar) OR LOWER(t.name) LIKE CAST(:search AS varchar))
              AND (CAST(:industry AS varchar) IS NULL OR t.industry_type = CAST(:industry AS varchar))
              AND (CAST(:status AS varchar) IS NULL OR t.status = CAST(:status AS varchar))
            ORDER BY t.created_at DESC, t.id ASC
            LIMIT :limit OFFSET :offset
            """;

    private static final String COUNT_TENANT_OWNERS_SQL = """
            SELECT count(DISTINCT u.id) FROM users u
            JOIN user_roles r ON r.user_id = u.id
            WHERE u.tenant_id = ? AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER')
            """;

    private static final String FIND_TENANT_OWNERS_SQL = """
            SELECT u.id, u.tenant_id, t.code AS tenant_code, t.name AS tenant_name,
                   u.username, u.full_name, u.email, u.status, u.must_change_password,
                   u.locked_until, u.created_at
            FROM users u JOIN tenants t ON t.id = u.tenant_id
            WHERE u.tenant_id = ? AND NOT t.is_system
              AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER'))
            ORDER BY u.created_at ASC, u.id ASC
            """;

    private static final String COUNT_OWNERS_SQL = """
            SELECT count(*) FROM users u JOIN tenants t ON t.id = u.tenant_id
            WHERE NOT t.is_system
              AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER'))
              AND (CAST(:search AS varchar) IS NULL OR LOWER(u.username) LIKE CAST(:search AS varchar) OR LOWER(u.full_name) LIKE CAST(:search AS varchar)
                   OR LOWER(COALESCE(u.email, '')) LIKE CAST(:search AS varchar) OR LOWER(t.code) LIKE CAST(:search AS varchar) OR LOWER(t.name) LIKE CAST(:search AS varchar))
              AND (CAST(:status AS varchar) IS NULL OR UPPER(u.status) = CAST(:status AS varchar))
              AND (CAST(:tenantId AS uuid) IS NULL OR u.tenant_id = CAST(:tenantId AS uuid))
            """;

    private static final String LIST_OWNERS_SQL = """
            SELECT u.id, u.tenant_id, t.code AS tenant_code, t.name AS tenant_name,
                   u.username, u.full_name, u.email, u.status, u.must_change_password,
                   u.locked_until, u.created_at
            FROM users u JOIN tenants t ON t.id = u.tenant_id
            WHERE NOT t.is_system
              AND EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role IN ('ROLE_BUSINESS_OWNER', 'BUSINESS_OWNER'))
              AND (CAST(:search AS varchar) IS NULL OR LOWER(u.username) LIKE CAST(:search AS varchar) OR LOWER(u.full_name) LIKE CAST(:search AS varchar)
                   OR LOWER(COALESCE(u.email, '')) LIKE CAST(:search AS varchar) OR LOWER(t.code) LIKE CAST(:search AS varchar) OR LOWER(t.name) LIKE CAST(:search AS varchar))
              AND (CAST(:status AS varchar) IS NULL OR UPPER(u.status) = CAST(:status AS varchar))
              AND (CAST(:tenantId AS uuid) IS NULL OR u.tenant_id = CAST(:tenantId AS uuid))
            ORDER BY u.created_at DESC, u.id ASC
            LIMIT :limit OFFSET :offset
            """;

    private final TenantRepository tenants;
    private final UserRepository users;
    private final TenantService tenantService;
    private final PasswordEncoder passwords;
    private final AdminAuditService audit;
    private final JdbcTemplate db;
    private final NamedParameterJdbcTemplate namedDb;

    public AdminPlatformService(TenantRepository tenants, UserRepository users, TenantService tenantService,
            PasswordEncoder passwords, AdminAuditService audit, JdbcTemplate db) {
        this.tenants = tenants;
        this.users = users;
        this.tenantService = tenantService;
        this.passwords = passwords;
        this.audit = audit;
        this.db = db;
        this.namedDb = new NamedParameterJdbcTemplate(db);
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard() {
        long activeTenants = count("SELECT count(*) FROM tenants WHERE NOT is_system AND status = 'ACTIVE'");
        long suspendedTenants = count("SELECT count(*) FROM tenants WHERE NOT is_system AND status = 'SUSPENDED'");
        long closedTenants = count("SELECT count(*) FROM tenants WHERE NOT is_system AND status = 'CLOSED'");
        long totalTenants = activeTenants + suspendedTenants + closedTenants;

        Map<String, Long> byIndustry = new LinkedHashMap<>();
        byIndustry.put(IndustryType.FNB_RESTAURANT.name(), 0L);
        byIndustry.put(IndustryType.ENTERTAINMENT_BILLIARDS.name(), 0L);
        byIndustry.put(IndustryType.ENTERTAINMENT_KARAOKE.name(), 0L);
        db.query("SELECT industry_type, count(*) AS cnt FROM tenants WHERE NOT is_system GROUP BY industry_type",
                rs -> {
                    byIndustry.put(rs.getString("industry_type"), rs.getLong("cnt"));
                });

        long totalOwners = count(COUNT_TOTAL_OWNERS_SQL);
        long activeOwners = count(COUNT_ACTIVE_OWNERS_SQL);
        long inactiveOwners = totalOwners - activeOwners;
        long lockedOwners = count(COUNT_LOCKED_OWNERS_SQL);

        long totalBranches = count(
                "SELECT count(*) FROM branches b JOIN tenants t ON t.id = b.tenant_id WHERE NOT t.is_system");
        long activeBranches = count(
                "SELECT count(*) FROM branches b JOIN tenants t ON t.id = b.tenant_id WHERE NOT t.is_system AND b.is_active = TRUE");
        long recentAuditCount24h = count(
                "SELECT count(*) FROM admin_audit_logs WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'");

        return new DashboardResponse(totalTenants, activeTenants, suspendedTenants, closedTenants, byIndustry,
                totalOwners, activeOwners, inactiveOwners, lockedOwners, totalBranches, activeBranches,
                recentAuditCount24h);
    }

    @Transactional(readOnly = true)
    public PageResponse<TenantSummary> listTenants(String search, IndustryType industry, TenantStatus status,
            int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.clamp(size, 1, 100);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("search", toSearchPattern(search), Types.VARCHAR)
                .addValue("industry", industry == null ? null : industry.name(), Types.VARCHAR)
                .addValue(META_STATUS, status == null ? null : status.name(), Types.VARCHAR)
                .addValue("limit", safeSize, Types.INTEGER)
                .addValue("offset", (long) safePage * safeSize, Types.BIGINT);

        Long total = namedDb.queryForObject(COUNT_TENANTS_SQL, params, Long.class);
        long totalElements = total == null ? 0L : total;
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);

        List<TenantSummary> items = namedDb.query(LIST_TENANTS_SQL, params, this::mapTenantSummary);
        return new PageResponse<>(items, safePage, safeSize, totalElements, totalPages);
    }

    @Transactional(readOnly = true)
    public TenantDetail getTenantDetail(UUID tenantId) {
        return loadTenantDetail(tenantId);
    }

    @Transactional
    public ProvisionTenantResponse provisionTenant(TenantContext actor, ProvisionTenantRequest req) {
        if (req.industryType() == null || req.industryType() == IndustryType.ENTERTAINMENT) {
            throw new BusinessRuleException("Cần chọn ngành F&B, bi-a hoặc karaoke cụ thể");
        }
        String code = normalizeCode(req.code());
        String name = normalizeRequiredText(req.name(), 255, INVALID_TENANT_NAME);
        String ownerUsername = normalizeUsername(req.ownerUsername());
        String ownerFullName = normalizeRequiredText(req.ownerFullName(), 255, INVALID_OWNER_NAME);
        String ownerEmail = normalizeEmail(req.ownerEmail());
        validatePassword(req.ownerPassword());

        if (tenants.existsByCode(code)) {
            throw new DuplicateCodeException("Mã doanh nghiệp đã tồn tại");
        }
        if (users.existsByUsername(ownerUsername)) {
            throw new DuplicateCodeException(DUPLICATE_USERNAME);
        }

        Tenant tenant = tenants.saveAndFlush(Tenant.builder()
                .code(code)
                .name(name)
                .industryType(req.industryType())
                .status(TenantStatus.ACTIVE)
                .system(false)
                .build());

        User owner = users.saveAndFlush(User.builder()
                .tenantId(tenant.getId())
                .username(ownerUsername)
                .fullName(ownerFullName)
                .email(ownerEmail)
                .passwordHash(passwords.encode(req.ownerPassword()))
                .status(STATUS_ACTIVE)
                .mustChangePassword(true)
                .roles(Set.of(ROLE_BUSINESS_OWNER))
                .build());

        audit.recordSuccess(actorRef(actor), new TargetRef(tenant.getId(), TARGET_TENANT, tenant.getId()),
                "TENANT_PROVISION", Map.of(
                        META_TENANT_CODE, tenant.getCode(),
                        "industryType", tenant.getIndustryType().name(),
                        "ownerId", owner.getId(),
                        META_OWNER_USERNAME, owner.getUsername()));

        OwnerSummary ownerDto = toOwnerSummary(owner, tenant);
        TenantDetail detail = new TenantDetail(tenant.getId(), tenant.getCode(), tenant.getName(),
                tenant.getIndustryType(), tenant.getStatus(), tenant.getCreatedAt(), tenant.getUpdatedAt(),
                0L, List.of(ownerDto));
        return new ProvisionTenantResponse(detail, ownerDto);
    }

    @Transactional
    public TenantDetail updateTenant(TenantContext actor, UUID tenantId, UpdateTenantRequest req) {
        lockCustomerTenant(tenantId);
        Tenant tenant = findCustomerTenant(tenantId);
        if (tenant.getStatus() == TenantStatus.CLOSED) {
            throw new IllegalStateTransitionException("Không thể chỉnh sửa doanh nghiệp đã đóng");
        }
        String name = normalizeRequiredText(req.name(), 255, INVALID_TENANT_NAME);
        String previousName = tenant.getName();
        tenant.setName(name);
        tenants.saveAndFlush(tenant);

        audit.recordSuccess(actorRef(actor), new TargetRef(tenant.getId(), TARGET_TENANT, tenant.getId()),
                "TENANT_UPDATE", Map.of(META_TENANT_CODE, tenant.getCode(), "previousName", previousName, "newName", name));

        return loadTenantDetail(tenantId);
    }

    @Transactional
    public TenantDetail suspendTenant(TenantContext actor, UUID tenantId) {
        lockCustomerTenant(tenantId);
        tenantService.updateStatus(tenantId, TenantStatus.SUSPENDED);
        audit.recordSuccess(actorRef(actor), new TargetRef(tenantId, TARGET_TENANT, tenantId),
                "TENANT_SUSPEND", Map.of(META_STATUS, TenantStatus.SUSPENDED.name()));
        return loadTenantDetail(tenantId);
    }

    @Transactional
    public TenantDetail activateTenant(TenantContext actor, UUID tenantId) {
        lockCustomerTenant(tenantId);
        tenantService.updateStatus(tenantId, TenantStatus.ACTIVE);
        audit.recordSuccess(actorRef(actor), new TargetRef(tenantId, TARGET_TENANT, tenantId),
                "TENANT_ACTIVATE", Map.of(META_STATUS, TenantStatus.ACTIVE.name()));
        return loadTenantDetail(tenantId);
    }

    @Transactional
    public OwnerSummary provisionOwner(TenantContext actor, UUID tenantId, CreateOwnerRequest req) {
        lockCustomerTenant(tenantId);
        Tenant tenant = findCustomerTenant(tenantId);
        if (tenant.getStatus() == TenantStatus.CLOSED) {
            throw new IllegalStateTransitionException("Không thể cấp tài khoản cho doanh nghiệp đã đóng");
        }
        long existingOwners = count(COUNT_TENANT_OWNERS_SQL, tenantId);
        if (existingOwners > 0) {
            throw new IllegalStateTransitionException("Doanh nghiệp đã có tài khoản Chủ doanh nghiệp");
        }

        String username = normalizeUsername(req.username());
        String fullName = normalizeRequiredText(req.fullName(), 255, INVALID_OWNER_NAME);
        String email = normalizeEmail(req.email());
        validatePassword(req.password());

        if (users.existsByUsername(username)) {
            throw new DuplicateCodeException(DUPLICATE_USERNAME);
        }

        User owner = users.saveAndFlush(User.builder()
                .tenantId(tenantId)
                .username(username)
                .fullName(fullName)
                .email(email)
                .passwordHash(passwords.encode(req.password()))
                .status(STATUS_ACTIVE)
                .mustChangePassword(true)
                .roles(Set.of(ROLE_BUSINESS_OWNER))
                .build());

        audit.recordSuccess(actorRef(actor), new TargetRef(tenantId, TARGET_OWNER, owner.getId()),
                "OWNER_PROVISION", Map.of(META_TENANT_CODE, tenant.getCode(), META_OWNER_USERNAME, owner.getUsername()));

        return toOwnerSummary(owner, tenant);
    }

    @Transactional(readOnly = true)
    public PageResponse<OwnerSummary> listOwners(String search, String status, UUID tenantId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.clamp(size, 1, 100);
        String statusFilter = status == null || status.isBlank() ? null : status.trim().toUpperCase(Locale.ROOT);
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("search", toSearchPattern(search), Types.VARCHAR)
                .addValue(META_STATUS, statusFilter, Types.VARCHAR)
                .addValue("tenantId", tenantId == null ? null : tenantId.toString(), Types.VARCHAR)
                .addValue("limit", safeSize, Types.INTEGER)
                .addValue("offset", (long) safePage * safeSize, Types.BIGINT);

        Long total = namedDb.queryForObject(COUNT_OWNERS_SQL, params, Long.class);
        long totalElements = total == null ? 0L : total;
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);

        List<OwnerSummary> items = namedDb.query(LIST_OWNERS_SQL, params, this::mapOwnerSummary);
        return new PageResponse<>(items, safePage, safeSize, totalElements, totalPages);
    }

    @Transactional
    public OwnerSummary updateOwner(TenantContext actor, UUID ownerId, UpdateOwnerRequest req) {
        LockedOwner locked = findLockedCustomerOwner(ownerId);
        String fullName = normalizeRequiredText(req.fullName(), 255, INVALID_OWNER_NAME);
        String email = normalizeEmail(req.email());
        User owner = locked.user();
        owner.setFullName(fullName);
        owner.setEmail(email);
        users.saveAndFlush(owner);

        audit.recordSuccess(actorRef(actor), new TargetRef(locked.tenant().getId(), TARGET_OWNER, owner.getId()),
                "OWNER_UPDATE", Map.of(META_OWNER_USERNAME, owner.getUsername()));

        return toOwnerSummary(owner, locked.tenant());
    }

    @Transactional
    public OwnerSummary deactivateOwner(TenantContext actor, UUID ownerId) {
        LockedOwner locked = findLockedCustomerOwner(ownerId);
        User owner = locked.user();
        if (!STATUS_INACTIVE.equalsIgnoreCase(owner.getStatus())) {
            owner.setStatus(STATUS_INACTIVE);
        }
        owner.setAuthVersion(owner.getAuthVersion() + 1);
        users.saveAndFlush(owner);

        audit.recordSuccess(actorRef(actor), new TargetRef(locked.tenant().getId(), TARGET_OWNER, owner.getId()),
                "OWNER_DEACTIVATE", Map.of(META_OWNER_USERNAME, owner.getUsername(), META_STATUS, STATUS_INACTIVE));

        return toOwnerSummary(owner, locked.tenant());
    }

    @Transactional
    public OwnerSummary activateOwner(TenantContext actor, UUID ownerId) {
        LockedOwner locked = findLockedCustomerOwner(ownerId);
        User owner = locked.user();
        owner.setStatus(STATUS_ACTIVE);
        users.saveAndFlush(owner);

        audit.recordSuccess(actorRef(actor), new TargetRef(locked.tenant().getId(), TARGET_OWNER, owner.getId()),
                "OWNER_ACTIVATE", Map.of(META_OWNER_USERNAME, owner.getUsername(), META_STATUS, STATUS_ACTIVE));

        return toOwnerSummary(owner, locked.tenant());
    }

    @Transactional
    public void resetOwnerPassword(TenantContext actor, UUID ownerId, ResetOwnerPasswordRequest req) {
        LockedOwner locked = findLockedCustomerOwner(ownerId);
        validatePassword(req.newPassword());
        User owner = locked.user();
        owner.setPasswordHash(passwords.encode(req.newPassword()));
        owner.setMustChangePassword(true);
        owner.setAuthVersion(owner.getAuthVersion() + 1);
        owner.setFailedLoginAttempts(0);
        owner.setLockedUntil(null);
        users.saveAndFlush(owner);

        audit.recordSuccess(actorRef(actor), new TargetRef(locked.tenant().getId(), TARGET_OWNER, owner.getId()),
                "OWNER_RESET_PASSWORD", Map.of(META_OWNER_USERNAME, owner.getUsername(), "mustChangePassword", true));
    }

    @Transactional
    public OwnerSummary unlockOwner(TenantContext actor, UUID ownerId) {
        LockedOwner locked = findLockedCustomerOwner(ownerId);
        User owner = locked.user();
        owner.setFailedLoginAttempts(0);
        owner.setLockedUntil(null);
        users.saveAndFlush(owner);

        audit.recordSuccess(actorRef(actor), new TargetRef(locked.tenant().getId(), TARGET_OWNER, owner.getId()),
                "OWNER_UNLOCK", Map.of(META_OWNER_USERNAME, owner.getUsername()));

        return toOwnerSummary(owner, locked.tenant());
    }

    @Transactional(readOnly = true)
    public HealthResponse getHealth() {
        String dbStatus = "DOWN";
        int appliedMigrations = 0;
        String latestVersion = "unknown";
        try {
            Integer ping = db.queryForObject("SELECT 1", Integer.class);
            if (ping != null && ping == 1) {
                dbStatus = "UP";
                appliedMigrations = queryAppliedMigrations();
                latestVersion = queryLatestMigrationVersion();
            }
        } catch (RuntimeException ex) {
            log.warn("Admin health check database query failed", ex);
            dbStatus = "DOWN";
        }
        long uptimeSeconds = ManagementFactory.getRuntimeMXBean().getUptime() / 1000L;
        return new HealthResponse(
                "UP".equals(dbStatus) ? "UP" : "DEGRADED",
                dbStatus,
                appliedMigrations,
                latestVersion,
                uptimeSeconds,
                OffsetDateTime.now(ZoneOffset.UTC));
    }

    private int queryAppliedMigrations() {
        Integer count = db.queryForObject(
                "SELECT count(*) FROM flyway_schema_history WHERE success = TRUE", Integer.class);
        return count == null ? 0 : count;
    }

    private String queryLatestMigrationVersion() {
        String version = db.queryForObject(
                "SELECT version FROM flyway_schema_history WHERE success = TRUE AND version IS NOT NULL ORDER BY installed_rank DESC LIMIT 1",
                String.class);
        return version == null ? "unknown" : "V" + version;
    }

    private TenantDetail loadTenantDetail(UUID tenantId) {
        Tenant tenant = findCustomerTenant(tenantId);
        long branchCount = count("SELECT count(*) FROM branches WHERE tenant_id = ?", tenantId);
        List<OwnerSummary> owners = db.query(FIND_TENANT_OWNERS_SQL, this::mapOwnerSummary, tenantId);
        return new TenantDetail(tenant.getId(), tenant.getCode(), tenant.getName(), tenant.getIndustryType(),
                tenant.getStatus(), tenant.getCreatedAt(), tenant.getUpdatedAt(), branchCount, owners);
    }

    private void lockCustomerTenant(UUID tenantId) {
        Boolean isSystem = db.query("SELECT is_system FROM tenants WHERE id = ? FOR UPDATE",
                (rs, rowNum) -> rs.getBoolean("is_system"), tenantId).stream().findFirst().orElse(null);
        if (isSystem == null || isSystem) {
            throw new ResourceNotFoundException(TENANT_NOT_FOUND);
        }
    }

    private Tenant findCustomerTenant(UUID tenantId) {
        return tenants.findById(tenantId)
                .filter(tenant -> !tenant.isSystem())
                .orElseThrow(() -> new ResourceNotFoundException(TENANT_NOT_FOUND));
    }

    private record LockedOwner(User user, Tenant tenant) {
    }

    private LockedOwner findLockedCustomerOwner(UUID ownerId) {
        boolean exists = !db.query("SELECT id FROM users WHERE id = ? FOR UPDATE",
                (rs, rowNum) -> rs.getObject("id", UUID.class), ownerId).isEmpty();
        if (!exists) {
            throw new ResourceNotFoundException(OWNER_NOT_FOUND);
        }
        User user = users.findById(ownerId)
                .orElseThrow(() -> new ResourceNotFoundException(OWNER_NOT_FOUND));
        boolean isOwner = user.getRoles().contains(ROLE_BUSINESS_OWNER) || user.getRoles().contains("BUSINESS_OWNER");
        boolean isAdmin = user.getRoles().contains("ROLE_SYSTEM_ADMIN") || user.getRoles().contains("SYSTEM_ADMIN");
        if (!isOwner || isAdmin) {
            throw new ResourceNotFoundException(OWNER_NOT_FOUND);
        }
        Tenant tenant = findCustomerTenant(user.getTenantId());
        return new LockedOwner(user, tenant);
    }

    private TenantSummary mapTenantSummary(ResultSet rs, int rowNum) throws SQLException {
        return new TenantSummary(
                rs.getObject("id", UUID.class),
                rs.getString("code"),
                rs.getString("name"),
                parseIndustry(rs.getString("industry_type")),
                TenantStatus.valueOf(rs.getString(META_STATUS)),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getLong("branch_count"),
                rs.getLong("owner_count"),
                rs.getString("owner_username"),
                rs.getString("owner_full_name"));
    }

    private static IndustryType parseIndustry(String raw) {
        if ("FNB".equalsIgnoreCase(raw)) {
            return IndustryType.FNB_RESTAURANT;
        }
        return Arrays.stream(IndustryType.values())
                .filter(val -> val.name().equals(raw))
                .findFirst()
                .orElse(IndustryType.ENTERTAINMENT);
    }

    private OwnerSummary mapOwnerSummary(ResultSet rs, int rowNum) throws SQLException {
        OffsetDateTime lockedUntil = rs.getObject("locked_until", OffsetDateTime.class);
        boolean isLocked = lockedUntil != null && lockedUntil.isAfter(OffsetDateTime.now(ZoneOffset.UTC));
        return new OwnerSummary(
                rs.getObject("id", UUID.class),
                rs.getObject("tenant_id", UUID.class),
                rs.getString("tenant_code"),
                rs.getString("tenant_name"),
                rs.getString("username"),
                rs.getString("full_name"),
                rs.getString("email"),
                rs.getString(META_STATUS),
                rs.getBoolean("must_change_password"),
                isLocked,
                isLocked ? lockedUntil : null,
                rs.getObject("created_at", OffsetDateTime.class));
    }

    private OwnerSummary toOwnerSummary(User owner, Tenant tenant) {
        OffsetDateTime lockedUntil = owner.getLockedUntil();
        boolean isLocked = lockedUntil != null && lockedUntil.isAfter(OffsetDateTime.now(ZoneOffset.UTC));
        return new OwnerSummary(
                owner.getId(),
                tenant.getId(),
                tenant.getCode(),
                tenant.getName(),
                owner.getUsername(),
                owner.getFullName(),
                owner.getEmail(),
                owner.getStatus(),
                owner.isMustChangePassword(),
                isLocked,
                isLocked ? lockedUntil : null,
                owner.getCreatedAt());
    }

    private static ActorRef actorRef(TenantContext actor) {
        return new ActorRef(actor.userId(), actor.username());
    }

    private static String toSearchPattern(String search) {
        if (search == null || search.isBlank()) {
            return null;
        }
        return "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
    }

    private long count(String sql, Object... args) {
        Long value = db.queryForObject(sql, Long.class, args);
        return value == null ? 0L : value;
    }

    private static String normalizeCode(String raw) {
        String code = raw == null ? "" : raw.trim();
        if (!CODE_PATTERN.matcher(code).matches()) {
            throw new BusinessRuleException("Mã doanh nghiệp chỉ gồm chữ, số, dấu gạch ngang/dưới/chấm (2–50 ký tự)");
        }
        return code;
    }

    private static String normalizeUsername(String raw) {
        String username = raw == null ? "" : raw.trim();
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            throw new BusinessRuleException("Tên đăng nhập chỉ gồm chữ, số, dấu gạch ngang/dưới/chấm (3–100 ký tự)");
        }
        return username;
    }

    private static String normalizeRequiredText(String raw, int maxLen, String message) {
        String trimmed = raw == null ? "" : raw.trim();
        if (trimmed.isEmpty() || trimmed.length() > maxLen) {
            throw new BusinessRuleException(message);
        }
        return trimmed;
    }

    private static String normalizeEmail(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        if (!isValidEmail(trimmed)) {
            throw new BusinessRuleException("Địa chỉ email không hợp lệ");
        }
        return trimmed;
    }

    private static boolean isValidEmail(String email) {
        if (email.length() > 255) {
            return false;
        }
        int at = email.indexOf('@');
        if (at <= 0 || at != email.lastIndexOf('@') || at == email.length() - 1) {
            return false;
        }
        for (int i = 0; i < email.length(); i++) {
            if (Character.isWhitespace(email.charAt(i))) {
                return false;
            }
        }
        String domain = email.substring(at + 1);
        int dot = domain.lastIndexOf('.');
        return dot > 0 && dot < domain.length() - 1 && !domain.contains("..");
    }

    private static void validatePassword(String password) {
        if (password == null || password.isBlank() || password.length() < 8
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new BusinessRuleException("Mật khẩu cần ít nhất 8 ký tự và không được quá dài");
        }
    }
}
