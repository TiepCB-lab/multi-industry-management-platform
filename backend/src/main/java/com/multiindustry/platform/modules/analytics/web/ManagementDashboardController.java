package com.multiindustry.platform.modules.analytics.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContextHolder;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/analytics")
public class ManagementDashboardController {
    private final JdbcTemplate db;
    public ManagementDashboardController(JdbcTemplate db) { this.db = db; }

    @GetMapping("/dashboard")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public Dashboard dashboard(@RequestParam UUID branchId) {
        var context = TenantContextHolder.getContext().filter(c -> c.tenantId() != null && c.isBranchAccessible(branchId))
                .orElseThrow(() -> new TenantAccessDeniedException("Không tìm thấy chi nhánh"));
        UUID tenant = context.tenantId();
        var zone = ZoneId.of("Asia/Ho_Chi_Minh");
        var start = LocalDate.now(zone).atStartOfDay(zone).toOffsetDateTime();
        var end = start.plusDays(1);
        return db.queryForObject("""
            SELECT
              (SELECT COALESCE(SUM(p.amount_paid),0) FROM payment_records p JOIN orders o ON o.id=p.order_id
                WHERE p.tenant_id=? AND o.tenant_id=? AND o.branch_id=? AND p.payment_status='SUCCESS' AND p.recorded_at>=? AND p.recorded_at<?) revenue,
              (SELECT COUNT(DISTINCT p.order_id) FROM payment_records p JOIN orders o ON o.id=p.order_id
                WHERE p.tenant_id=? AND o.tenant_id=? AND o.branch_id=? AND p.payment_status='SUCCESS' AND p.recorded_at>=? AND p.recorded_at<?) completed,
              (SELECT COUNT(*) FROM operational_resources WHERE tenant_id=? AND branch_id=? AND status='OCCUPIED') occupied,
              (SELECT COUNT(*) FROM operational_resources WHERE tenant_id=? AND branch_id=?) resources,
              (SELECT COUNT(*) FROM orders WHERE tenant_id=? AND branch_id=? AND status='PENDING_PAYMENT') pending,
              CURRENT_TIMESTAMP AS fetched_at
            """, (rs, row) -> new Dashboard(rs.getBigDecimal("revenue"), rs.getLong("completed"), rs.getLong("occupied"),
                rs.getLong("resources"), rs.getLong("pending"), rs.getObject("fetched_at", OffsetDateTime.class)),
                tenant, tenant, branchId, start, end, tenant, tenant, branchId, start, end,
                tenant, branchId, tenant, branchId, tenant, branchId);
    }
    public record Dashboard(BigDecimal revenue, long completed, long occupied, long resources, long pending, OffsetDateTime fetchedAt) { }
}
