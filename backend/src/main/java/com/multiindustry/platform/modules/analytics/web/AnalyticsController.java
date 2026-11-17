package com.multiindustry.platform.modules.analytics.web;

import com.multiindustry.platform.modules.analytics.service.AnalyticsService;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContextHolder;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Controller cung cấp REST API báo cáo doanh thu và hiệu suất khai thác tài nguyên.
 */
@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/revenue/daily")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public List<AnalyticsService.DailyRevenue> dailyRevenue(@RequestParam UUID branchId,
                                                           @RequestParam LocalDate startDate,
                                                           @RequestParam LocalDate endDate) {
        var context = TenantContextHolder.getContext().filter(c -> c.tenantId() != null && c.isBranchAccessible(branchId))
                .orElseThrow(() -> new TenantAccessDeniedException("Không tìm thấy chi nhánh"));
        if (startDate.isAfter(endDate)) throw new BusinessRuleException("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc");
        return analyticsService.getDailyRevenueReport(context.tenantId(), branchId, startDate, endDate);
    }
    // TODO: Định nghĩa GET /api/v1/analytics/resources/utilization (ROLE_BUSINESS_OWNER, ROLE_BRANCH_MANAGER)
}
