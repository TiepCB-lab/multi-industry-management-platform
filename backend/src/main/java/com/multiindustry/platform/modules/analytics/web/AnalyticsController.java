package com.multiindustry.platform.modules.analytics.web;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.analytics.service.AnalyticsService;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Controller cung cấp REST API báo cáo doanh thu, sản phẩm bán chạy và hiệu suất khai thác tài nguyên từ Data Mart.
 */
@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {

    private static final String BRANCH_NOT_FOUND = "Không tìm thấy chi nhánh";
    private static final String INVALID_DATE_RANGE = "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc";
    private static final String ACCESS_DENIED = "Truy cập bị từ chối";

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/revenue/daily")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public List<AnalyticsService.DailyRevenue> dailyRevenue(
            @RequestParam UUID branchId,
            @RequestParam LocalDate startDate,
            @RequestParam LocalDate endDate) {
        UUID tenantId = resolveTenantForBranch(branchId);
        validateDateRange(startDate, endDate);
        return analyticsService.getDailyRevenueReport(tenantId, branchId, startDate, endDate);
    }

    @GetMapping("/revenue/payment-methods")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public List<AnalyticsService.PaymentMethodDailyRevenue> dailyPaymentMethodRevenue(
            @RequestParam UUID branchId,
            @RequestParam LocalDate startDate,
            @RequestParam LocalDate endDate) {
        UUID tenantId = resolveTenantForBranch(branchId);
        validateDateRange(startDate, endDate);
        return analyticsService.getDailyPaymentMethodRevenue(tenantId, branchId, startDate, endDate);
    }

    @GetMapping("/resources/utilization")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public List<AnalyticsService.ResourceUtilization> resourceUtilization(
            @RequestParam UUID branchId,
            @RequestParam LocalDate startDate,
            @RequestParam LocalDate endDate) {
        UUID tenantId = resolveTenantForBranch(branchId);
        validateDateRange(startDate, endDate);
        return analyticsService.getResourceUtilizationReport(tenantId, branchId, startDate, endDate);
    }

    @GetMapping("/products/top")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public List<AnalyticsService.TopProductSales> topProducts(
            @RequestParam UUID branchId,
            @RequestParam LocalDate startDate,
            @RequestParam LocalDate endDate,
            @RequestParam(defaultValue = "5") int limit) {
        UUID tenantId = resolveTenantForBranch(branchId);
        validateDateRange(startDate, endDate);
        int safeLimit = Math.clamp(limit, 1, 50);
        return analyticsService.getTopProductsReport(tenantId, branchId, startDate, endDate, safeLimit);
    }

    @GetMapping("/batch/latest")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public ResponseEntity<AnalyticsService.LatestBatchInfo> latestBatch() {
        resolveTenant();
        return analyticsService.getLatestBatchInfo()
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/branches/summary")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public List<AnalyticsService.BranchRevenueSummary> branchesSummary(
            @RequestParam LocalDate startDate,
            @RequestParam LocalDate endDate) {
        UUID tenantId = resolveTenant();
        validateDateRange(startDate, endDate);
        TenantContext context = TenantContextHolder.getContext()
                .orElseThrow(() -> new TenantAccessDeniedException(ACCESS_DENIED));
        return analyticsService.getBranchesSummary(tenantId, startDate, endDate).stream()
                .filter(branch -> context.isBranchAccessible(branch.branchId()))
                .toList();
    }

    private static UUID resolveTenantForBranch(UUID branchId) {
        TenantContext context = TenantContextHolder.getContext()
                .orElseThrow(() -> new TenantAccessDeniedException(BRANCH_NOT_FOUND));
        if (context.tenantId() == null || !context.isBranchAccessible(branchId)) {
            throw new TenantAccessDeniedException(BRANCH_NOT_FOUND);
        }
        return context.tenantId();
    }

    private static UUID resolveTenant() {
        TenantContext context = TenantContextHolder.getContext()
                .orElseThrow(() -> new TenantAccessDeniedException(ACCESS_DENIED));
        if (context.tenantId() == null) {
            throw new TenantAccessDeniedException(ACCESS_DENIED);
        }
        return context.tenantId();
    }

    private static void validateDateRange(LocalDate startDate, LocalDate endDate) {
        if (startDate.isAfter(endDate)) {
            throw new BusinessRuleException(INVALID_DATE_RANGE);
        }
    }
}
