package com.multiindustry.platform.modules.catalog.web;

import com.multiindustry.platform.modules.catalog.service.CatalogService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Controller cung cấp REST API quản lý danh mục món ăn và dịch vụ.
 */
@RestController
@RequestMapping("/api/v1/catalog/items")
public class CatalogController {

    private final CatalogService catalogService;

    public CatalogController(CatalogService catalogService) {
        this.catalogService = catalogService;
    }

    // TODO: Định nghĩa GET /api/v1/catalog/items (Tất cả nhân viên & quản lý chi nhánh)
    // TODO: Định nghĩa POST /api/v1/catalog/items (ROLE_BUSINESS_OWNER)
    // TODO: Định nghĩa PUT /api/v1/catalog/items/{id} (ROLE_BUSINESS_OWNER)
}
