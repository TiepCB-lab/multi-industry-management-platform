package com.multiindustry.platform.modules.configuration.repository;

import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository truy vấn dữ liệu chính sách giá.
 */
@Repository
public interface PricingPolicyRepository extends JpaRepository<PricingPolicy, UUID> {

    // TODO: Khai báo findAllByTenantId(UUID tenantId): List<PricingPolicy>
    // TODO: Khai báo findByIdAndTenantId(UUID id, UUID tenantId): Optional<PricingPolicy>
}
