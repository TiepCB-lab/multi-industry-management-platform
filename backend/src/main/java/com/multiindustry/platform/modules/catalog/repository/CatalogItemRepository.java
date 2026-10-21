package com.multiindustry.platform.modules.catalog.repository;

import com.multiindustry.platform.modules.catalog.domain.CatalogItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn dữ liệu mặt hàng danh mục theo Tenant.
 */
@Repository
public interface CatalogItemRepository extends JpaRepository<CatalogItem, UUID> {

    // TODO: Khai báo findAllByTenantId(UUID tenantId): List<CatalogItem>
    // TODO: Khai báo findByIdAndTenantId(UUID id, UUID tenantId): Optional<CatalogItem>
    // TODO: Khai báo findAllByTenantIdAndIsActiveTrue(UUID tenantId): List<CatalogItem>
    // TODO: Khai báo findByTenantIdAndCode(UUID tenantId, String code): Optional<CatalogItem>
}
