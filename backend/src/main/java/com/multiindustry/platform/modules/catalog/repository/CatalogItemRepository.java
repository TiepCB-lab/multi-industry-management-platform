package com.multiindustry.platform.modules.catalog.repository;

import com.multiindustry.platform.modules.catalog.domain.CatalogItem;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CatalogItemRepository extends JpaRepository<CatalogItem, UUID> {
    List<CatalogItem> findAllByTenantId(UUID tenantId);

    Optional<CatalogItem> findByIdAndTenantId(UUID id, UUID tenantId);

    Optional<CatalogItem> findByTenantIdAndCode(UUID tenantId, String code);
}
