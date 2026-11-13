package com.multiindustry.platform.modules.configuration.web;

import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import com.multiindustry.platform.modules.configuration.repository.PricingPolicyRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/configurations")
public class PricingPolicyListController {
    private final PricingPolicyRepository policies;
    public PricingPolicyListController(PricingPolicyRepository policies) { this.policies = policies; }

    @GetMapping("/pricing-policies")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public List<Policy> list() {
        return policies.findAllByTenantId(TenantContextHolder.getRequiredTenantId()).stream()
                .filter(p -> p.isActive() && p.getStrategyType() == PricingStrategyType.TIME_BASED)
                .map(p -> new Policy(p.getId(), p.getName())).toList();
    }
    public record Policy(UUID id, String name) { }
}
