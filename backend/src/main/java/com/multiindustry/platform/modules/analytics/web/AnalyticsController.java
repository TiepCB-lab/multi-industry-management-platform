package com.multiindustry.platform.modules.analytics.web;

import com.multiindustry.platform.modules.analytics.service.AnalyticsService;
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

    // TODO: Định nghĩa GET /api/v1/analytics/revenue/daily (ROLE_BUSINESS_OWNER, ROLE_BRANCH_MANAGER)
    // TODO: Định nghĩa GET /api/v1/analytics/resources/utilization (ROLE_BUSINESS_OWNER, ROLE_BRANCH_MANAGER)
}
