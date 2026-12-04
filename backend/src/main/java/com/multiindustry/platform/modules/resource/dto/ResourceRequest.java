package com.multiindustry.platform.modules.resource.dto;

import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record ResourceRequest(
        @NotNull UUID branchId,
        @NotBlank @Size(max = 50) String code,
        @NotBlank @Size(max = 100) String name,
        @NotNull ResourceType resourceType,
        @NotNull @Min(1) Integer capacity,
        @NotNull ResourceStatus status,
        UUID pricingPolicyId) {
}
