package com.multiindustry.platform.modules.analytics.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;



/**
 * Service truy vấn báo cáo phân tích tổng hợp từ schema analytics (Data Mart).
 * Đảm bảo chỉ đọc (read-only), không làm ảnh hưởng đến hiệu năng bảng giao dịch OLTP.
 */
@Service
@Transactional(readOnly = true)
public class AnalyticsService {

    private final JdbcTemplate jdbcTemplate;

    public AnalyticsService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<DailyRevenue> getDailyRevenueReport(UUID tenantId, UUID branchId, LocalDate startDate, LocalDate endDate) {
        return jdbcTemplate.query("""
            SELECT d.full_date, f.total_revenue, f.product_revenue, f.time_service_revenue,
                   f.completed_orders_count, f.cancelled_orders_count
            FROM analytics.fact_daily_revenue f
            JOIN analytics.dim_date d ON d.date_key = f.date_key
            WHERE f.tenant_id = ? AND f.branch_id = ? AND d.full_date >= ? AND d.full_date <= ?
            ORDER BY d.full_date
            """, (rs, row) -> new DailyRevenue(rs.getObject("full_date", LocalDate.class),
                rs.getBigDecimal("total_revenue"), rs.getBigDecimal("product_revenue"),
                rs.getBigDecimal("time_service_revenue"), rs.getLong("completed_orders_count"),
                rs.getLong("cancelled_orders_count")), tenantId, branchId, startDate, endDate);
    }

    public record DailyRevenue(LocalDate date, BigDecimal totalRevenue, BigDecimal productRevenue,
                               BigDecimal timeServiceRevenue, long completedOrdersCount, long cancelledOrdersCount) { }
    // TODO: Triển khai getResourceUtilizationReport(UUID tenantId, UUID branchId, LocalDate date)
    //       Truy vấn từ bảng analytics.fact_resource_utilization kết hợp dim_resource
}
