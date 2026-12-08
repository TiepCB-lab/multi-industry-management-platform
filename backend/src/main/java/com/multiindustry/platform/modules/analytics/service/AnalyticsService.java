package com.multiindustry.platform.modules.analytics.service;

import com.multiindustry.platform.common.util.BusinessTimeWindow;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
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

    private static final String TOTAL_REVENUE_COLUMN = "total_revenue";

    private final JdbcTemplate jdbcTemplate;

    public AnalyticsService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * Báo cáo doanh thu hàng ngày theo chi nhánh và khoảng thời gian.
     */
    public List<DailyRevenue> getDailyRevenueReport(UUID tenantId, UUID branchId, LocalDate startDate, LocalDate endDate) {
        return jdbcTemplate.query("""
            SELECT d.full_date, f.total_revenue, f.product_revenue, f.time_service_revenue,
                   f.completed_orders_count, f.cancelled_orders_count,
                   COALESCE(f.average_order_value, 0.00) AS average_order_value
            FROM analytics.fact_daily_revenue f
            JOIN analytics.dim_date d ON d.date_key = f.date_key
            WHERE f.tenant_id = ? AND f.branch_id = ? AND d.full_date >= ? AND d.full_date <= ?
            ORDER BY d.full_date
            """, (rs, row) -> new DailyRevenue(
                rs.getObject("full_date", LocalDate.class),
                rs.getBigDecimal(TOTAL_REVENUE_COLUMN),
                rs.getBigDecimal("product_revenue"),
                rs.getBigDecimal("time_service_revenue"),
                rs.getLong("completed_orders_count"),
                rs.getLong("cancelled_orders_count"),
                rs.getBigDecimal("average_order_value") != null ? rs.getBigDecimal("average_order_value") : BigDecimal.ZERO
            ), tenantId, branchId, startDate, endDate);
    }

    /**
     * Báo cáo hiệu suất khai thác bàn/phòng (Resource Utilization) theo chi nhánh và khoảng thời gian.
     */
    public List<ResourceUtilization> getResourceUtilizationReport(UUID tenantId, UUID branchId, LocalDate startDate, LocalDate endDate) {
        return jdbcTemplate.query("""
            SELECT r.resource_id, r.resource_name, r.resource_type,
                   COALESCE(SUM(f.total_available_hours), 0) AS total_available_hours,
                   COALESCE(SUM(f.total_occupied_hours), 0) AS total_occupied_hours,
                   CASE WHEN COALESCE(SUM(f.total_available_hours), 0) > 0
                        THEN ROUND((SUM(f.total_occupied_hours) / SUM(f.total_available_hours) * 100)::numeric, 2)
                        ELSE 0.00 END AS occupancy_rate_percentage,
                   COALESCE(SUM(f.session_count), 0) AS session_count
            FROM analytics.dim_resource r
            LEFT JOIN (
                SELECT f.resource_id, f.total_available_hours, f.total_occupied_hours, f.session_count
                FROM analytics.fact_resource_utilization f
                JOIN analytics.dim_date d ON d.date_key = f.date_key
                WHERE f.tenant_id = ? AND f.branch_id = ? AND d.full_date >= ? AND d.full_date <= ?
            ) f ON f.resource_id = r.resource_id
            WHERE r.tenant_id = ? AND r.branch_id = ?
            GROUP BY r.resource_id, r.resource_name, r.resource_type
            ORDER BY occupancy_rate_percentage DESC, total_occupied_hours DESC
            """, (rs, row) -> new ResourceUtilization(
                rs.getObject("resource_id", UUID.class),
                rs.getString("resource_name"),
                rs.getString("resource_type"),
                rs.getBigDecimal("total_available_hours"),
                rs.getBigDecimal("total_occupied_hours"),
                rs.getBigDecimal("occupancy_rate_percentage"),
                rs.getLong("session_count")
            ), tenantId, branchId, startDate, endDate, tenantId, branchId);
    }

    /**
     * Báo cáo top mặt hàng / sản phẩm bán chạy nhất theo chi nhánh và khoảng thời gian.
     */
    public List<TopProductSales> getTopProductsReport(UUID tenantId, UUID branchId, LocalDate startDate, LocalDate endDate, int limit) {
        return jdbcTemplate.query("""
            SELECT c.catalog_item_id, c.item_name, c.item_code,
                   COALESCE(SUM(f.quantity_sold), 0) AS total_quantity,
                   COALESCE(SUM(f.total_sales_amount), 0) AS total_revenue
            FROM analytics.fact_product_sales_daily f
            JOIN analytics.dim_catalog_item c ON c.catalog_item_id = f.catalog_item_id
            JOIN analytics.dim_date d ON d.date_key = f.date_key
            WHERE f.tenant_id = ? AND f.branch_id = ? AND d.full_date >= ? AND d.full_date <= ?
            GROUP BY c.catalog_item_id, c.item_name, c.item_code
            ORDER BY total_revenue DESC, total_quantity DESC
            LIMIT ?
            """, (rs, row) -> new TopProductSales(
                rs.getObject("catalog_item_id", UUID.class),
                rs.getString("item_name"),
                rs.getString("item_code"),
                rs.getLong("total_quantity"),
                rs.getBigDecimal(TOTAL_REVENUE_COLUMN)
            ), tenantId, branchId, startDate, endDate, limit);
    }

    /**
     * Lấy thông tin mẻ ETL mới nhất từ bảng nhật ký etl_batch_log.
     */
    public Optional<LatestBatchInfo> getLatestBatchInfo() {
        List<LatestBatchInfo> batches = jdbcTemplate.query("""
            SELECT batch_id, started_at, completed_at, status, last_extracted_timestamp,
                   records_extracted, records_loaded, error_message
            FROM analytics.etl_batch_log
            ORDER BY started_at DESC
            LIMIT 1
            """, (rs, row) -> new LatestBatchInfo(
                rs.getObject("batch_id", UUID.class),
                rs.getObject("started_at", OffsetDateTime.class),
                rs.getObject("completed_at", OffsetDateTime.class),
                rs.getString("status"),
                rs.getObject("last_extracted_timestamp", OffsetDateTime.class),
                rs.getObject("records_extracted", Integer.class),
                rs.getObject("records_loaded", Integer.class),
                rs.getString("error_message")
            ));
        return batches.isEmpty() ? Optional.empty() : Optional.of(batches.get(0));
    }

    /**
     * Báo cáo so sánh tổng quan doanh thu giữa các chi nhánh trong cùng tenant.
     */
    public List<BranchRevenueSummary> getBranchesSummary(UUID tenantId, LocalDate startDate, LocalDate endDate) {
        return jdbcTemplate.query("""
            SELECT b.branch_id, b.branch_name,
                   COALESCE(SUM(f.total_revenue), 0) AS total_revenue,
                   COALESCE(SUM(f.completed_orders_count), 0) AS completed_orders_count
            FROM analytics.dim_branch b
            LEFT JOIN (
                SELECT f.branch_id, f.total_revenue, f.completed_orders_count
                FROM analytics.fact_daily_revenue f
                JOIN analytics.dim_date d ON d.date_key = f.date_key
                WHERE f.tenant_id = ? AND d.full_date >= ? AND d.full_date <= ?
            ) f ON f.branch_id = b.branch_id
            WHERE b.tenant_id = ? AND b.is_active = TRUE
            GROUP BY b.branch_id, b.branch_name
            ORDER BY total_revenue DESC
            """, (rs, row) -> new BranchRevenueSummary(
                rs.getObject("branch_id", UUID.class),
                rs.getString("branch_name"),
                rs.getBigDecimal(TOTAL_REVENUE_COLUMN),
                rs.getLong("completed_orders_count")
            ), tenantId, startDate, endDate, tenantId);
    }

    /**
     * Báo cáo đối soát doanh thu theo hình thức thanh toán (Tiền mặt, Chuyển khoản, Thẻ)
     * đọc trực tiếp thời gian thực từ payment_records theo ngày Việt Nam để chốt sổ.
     */
    public List<PaymentMethodDailyRevenue> getDailyPaymentMethodRevenue(
            UUID tenantId, UUID branchId, LocalDate startDate, LocalDate endDate) {
        OffsetDateTime start = BusinessTimeWindow.rangeStart(startDate);
        OffsetDateTime end = BusinessTimeWindow.rangeEnd(endDate);
        return jdbcTemplate.query("""
            SELECT (p.recorded_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS business_date,
                   COALESCE(SUM(p.amount_paid) FILTER (WHERE p.payment_method = 'CASH'), 0) AS cash_revenue,
                   COUNT(*) FILTER (WHERE p.payment_method = 'CASH') AS cash_count,
                   COALESCE(SUM(p.amount_paid) FILTER (WHERE p.payment_method = 'TRANSFER'), 0) AS transfer_revenue,
                   COUNT(*) FILTER (WHERE p.payment_method = 'TRANSFER') AS transfer_count,
                   COALESCE(SUM(p.amount_paid) FILTER (WHERE p.payment_method = 'CARD'), 0) AS card_revenue,
                   COUNT(*) FILTER (WHERE p.payment_method = 'CARD') AS card_count,
                   COALESCE(SUM(p.amount_paid), 0) AS total_revenue,
                   COUNT(*) AS total_count
            FROM payment_records p
            JOIN orders o ON o.id = p.order_id AND o.tenant_id = p.tenant_id
            WHERE p.tenant_id = ? AND o.branch_id = ?
              AND p.payment_status = 'SUCCESS'
              AND p.recorded_at >= ? AND p.recorded_at < ?
            GROUP BY business_date
            ORDER BY business_date
            """, (rs, row) -> new PaymentMethodDailyRevenue(
                rs.getObject("business_date", LocalDate.class),
                rs.getBigDecimal("cash_revenue"),
                rs.getLong("cash_count"),
                rs.getBigDecimal("transfer_revenue"),
                rs.getLong("transfer_count"),
                rs.getBigDecimal("card_revenue"),
                rs.getLong("card_count"),
                rs.getBigDecimal(TOTAL_REVENUE_COLUMN),
                rs.getLong("total_count")
            ), tenantId, branchId, start, end);
    }

    public record DailyRevenue(
        LocalDate date,
        BigDecimal totalRevenue,
        BigDecimal productRevenue,
        BigDecimal timeServiceRevenue,
        long completedOrdersCount,
        long cancelledOrdersCount,
        BigDecimal averageOrderValue
    ) { }

    public record ResourceUtilization(
        UUID resourceId,
        String resourceName,
        String resourceType,
        BigDecimal totalAvailableHours,
        BigDecimal totalOccupiedHours,
        BigDecimal occupancyRatePercentage,
        long sessionCount
    ) { }

    public record TopProductSales(
        UUID productId,
        String productName,
        String productCode,
        long quantitySold,
        BigDecimal totalRevenue
    ) { }

    public record LatestBatchInfo(
        UUID batchId,
        OffsetDateTime startedAt,
        OffsetDateTime completedAt,
        String status,
        OffsetDateTime lastExtractedTimestamp,
        Integer recordsExtracted,
        Integer recordsLoaded,
        String errorMessage
    ) { }

    public record BranchRevenueSummary(
        UUID branchId,
        String branchName,
        BigDecimal totalRevenue,
        long completedOrdersCount
    ) { }

    public record PaymentMethodDailyRevenue(
        LocalDate date,
        BigDecimal cashRevenue,
        long cashCount,
        BigDecimal transferRevenue,
        long transferCount,
        BigDecimal cardRevenue,
        long cardCount,
        BigDecimal totalRevenue,
        long totalCount
    ) { }
}
