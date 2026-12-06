package com.multiindustry.platform.modules.resource.web;

import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/branches/{branchId}/resource-operational-view")
public class ResourceOperationalViewController {
    private final JdbcTemplate db;
    public ResourceOperationalViewController(JdbcTemplate db) { this.db = db; }

    public record Entry(UUID resourceId, String state, UUID orderId, UUID sessionId, Instant startTime) { }
    public record View(Instant serverTime, List<Entry> resources) { }

    @GetMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public View get(@PathVariable UUID branchId) {
        TenantContext context = TenantContextHolder.getContext().filter(value -> value.tenantId() != null)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy chi nhánh"));
        if (!context.isBranchAccessible(branchId)) throw new ResourceNotFoundException("Không tìm thấy chi nhánh");
        Instant serverTime = db.queryForObject("SELECT CURRENT_TIMESTAMP", (rs, row) -> rs.getTimestamp(1).toInstant());
        List<Entry> entries = db.query("""
            SELECT r.id, r.resource_type, r.status, r.current_session_id,
                   o.id AS order_id, o.status AS order_status, o.session_id AS order_session_id,
                   s.id AS session_id, s.order_id AS session_order_id, s.start_time,
                   (SELECT count(*) FROM orders x WHERE x.tenant_id=r.tenant_id AND x.branch_id=r.branch_id AND x.resource_id=r.id AND x.status IN ('OPEN','PENDING_PAYMENT')) AS order_count
            FROM operational_resources r
            LEFT JOIN LATERAL (SELECT id, status, session_id FROM orders x WHERE x.tenant_id=r.tenant_id AND x.branch_id=r.branch_id AND x.resource_id=r.id AND x.status IN ('OPEN','PENDING_PAYMENT') ORDER BY x.created_at DESC LIMIT 1) o ON true
            LEFT JOIN LATERAL (SELECT id, order_id, start_time FROM sessions x WHERE x.tenant_id=r.tenant_id AND x.branch_id=r.branch_id AND x.resource_id=r.id AND x.status='ACTIVE' LIMIT 1) s ON true
            WHERE r.tenant_id=? AND r.branch_id=?
            """, (rs, row) -> {
                UUID order = rs.getObject("order_id", UUID.class);
                UUID session = rs.getObject("session_id", UUID.class);
                UUID current = rs.getObject("current_session_id", UUID.class);
                String status = rs.getString("status");
                String orderStatus = rs.getString("order_status");
                boolean fnb = "TABLE_FNB".equals(rs.getString("resource_type"));
                boolean invalid = rs.getInt("order_count") > 1
                        || ("AVAILABLE".equals(status) && (order != null || session != null || current != null))
                        || ("OCCUPIED".equals(status) && order == null)
                        || (("RESERVED".equals(status) || "MAINTENANCE".equals(status)) && (order != null || session != null || current != null))
                        || (session != null && (!session.equals(current) || !session.equals(rs.getObject("order_session_id", UUID.class)) || !Objects.equals(order, rs.getObject("session_order_id", UUID.class))))
                        || (fnb && session != null)
                        || (!fnb && "OPEN".equals(orderStatus) && session == null);
                String state = invalid ? "INCONSISTENT" : "PENDING_PAYMENT".equals(orderStatus) ? "PENDING_PAYMENT" : status;
                return new Entry(rs.getObject("id", UUID.class), state, order, session,
                        rs.getTimestamp("start_time") == null ? null : rs.getTimestamp("start_time").toInstant());
            }, context.tenantId(), branchId);
        return new View(serverTime, entries);
    }
}
