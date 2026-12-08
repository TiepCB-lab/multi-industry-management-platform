package com.multiindustry.platform.modules.analytics.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.common.util.BusinessTimeWindow;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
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
        var start = BusinessTimeWindow.todayStart();
        var end = start.plusDays(1);
        return db.queryForObject("""
            WITH today_payments AS (
                SELECT p.order_id, p.payment_method, p.amount_paid
                FROM payment_records p
                JOIN orders o ON o.id = p.order_id
                WHERE p.tenant_id = ? AND o.tenant_id = ? AND o.branch_id = ?
                  AND p.payment_status = 'SUCCESS'
                  AND p.recorded_at >= ? AND p.recorded_at < ?
            )
            SELECT
              (SELECT COALESCE(SUM(amount_paid), 0) FROM today_payments) AS revenue,
              (SELECT COUNT(DISTINCT order_id) FROM today_payments) AS completed,
              (SELECT COUNT(*) FROM operational_resources WHERE tenant_id = ? AND branch_id = ? AND status = 'OCCUPIED') AS occupied,
              (SELECT COUNT(*) FROM operational_resources WHERE tenant_id = ? AND branch_id = ?) AS resources,
              (SELECT COUNT(*) FROM orders WHERE tenant_id = ? AND branch_id = ? AND status = 'PENDING_PAYMENT') AS pending,
              CURRENT_TIMESTAMP AS fetched_at,
              (SELECT COALESCE(SUM(amount_paid) FILTER (WHERE payment_method = 'CASH'), 0) FROM today_payments) AS cash_revenue,
              (SELECT COUNT(*) FILTER (WHERE payment_method = 'CASH') FROM today_payments) AS cash_count,
              (SELECT COALESCE(SUM(amount_paid) FILTER (WHERE payment_method = 'TRANSFER'), 0) FROM today_payments) AS transfer_revenue,
              (SELECT COUNT(*) FILTER (WHERE payment_method = 'TRANSFER') FROM today_payments) AS transfer_count,
              (SELECT COALESCE(SUM(amount_paid) FILTER (WHERE payment_method = 'CARD'), 0) FROM today_payments) AS card_revenue,
              (SELECT COUNT(*) FILTER (WHERE payment_method = 'CARD') FROM today_payments) AS card_count
            """, (rs, row) -> new Dashboard(
                rs.getBigDecimal("revenue"),
                rs.getLong("completed"),
                rs.getLong("occupied"),
                rs.getLong("resources"),
                rs.getLong("pending"),
                rs.getObject("fetched_at", OffsetDateTime.class),
                rs.getBigDecimal("cash_revenue"),
                rs.getLong("cash_count"),
                rs.getBigDecimal("transfer_revenue"),
                rs.getLong("transfer_count"),
                rs.getBigDecimal("card_revenue"),
                rs.getLong("card_count")),
                tenant, tenant, branchId, start, end,
                tenant, branchId, tenant, branchId, tenant, branchId);
    }
    public record Dashboard(
            BigDecimal revenue,
            long completed,
            long occupied,
            long resources,
            long pending,
            OffsetDateTime fetchedAt,
            BigDecimal cashRevenue,
            long cashCount,
            BigDecimal transferRevenue,
            long transferCount,
            BigDecimal cardRevenue,
            long cardCount) { }
}
