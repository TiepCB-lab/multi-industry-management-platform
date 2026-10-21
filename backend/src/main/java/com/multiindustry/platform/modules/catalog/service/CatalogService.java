package com.multiindustry.platform.modules.catalog.service;

import com.multiindustry.platform.modules.catalog.domain.CatalogItem;
import com.multiindustry.platform.modules.catalog.repository.CatalogItemRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Service quản lý danh mục sản phẩm, món ăn và dịch vụ.
 */
@Service
@Transactional
public class CatalogService {

    private final CatalogItemRepository catalogItemRepository;

    public CatalogService(CatalogItemRepository catalogItemRepository) {
        this.catalogItemRepository = catalogItemRepository;
    }

    // TODO: Triển khai getItemsByTenant(UUID tenantId)
    // TODO: Triển khai createItem(UUID tenantId, CreateCatalogItemDto dto)
    // TODO: Triển khai updateItem(UUID tenantId, UUID itemId, UpdateCatalogItemDto dto)
    // TODO: Cung cấp phương thức công khai getItemSnapshot(UUID itemId, UUID tenantId) cho module Order gọi
}
