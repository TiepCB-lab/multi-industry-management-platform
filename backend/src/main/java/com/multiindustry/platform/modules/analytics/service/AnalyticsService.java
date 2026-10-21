package com.multiindustry.platform.modules.analytics.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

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

    // TODO: Triển khai getDailyRevenueReport(UUID tenantId, UUID branchId, LocalDate startDate, LocalDate endDate)
    //       Truy vấn từ bảng analytics.fact_daily_revenue kết hợp dim_date
    // TODO: Triển khai getResourceUtilizationReport(UUID tenantId, UUID branchId, LocalDate date)
    //       Truy vấn từ bảng analytics.fact_resource_utilization kết hợp dim_resource
}
