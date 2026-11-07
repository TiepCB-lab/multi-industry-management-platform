package com.multiindustry.platform.modules.tenant.dto;

import com.multiindustry.platform.modules.tenant.domain.IndustryType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record TenantRequest(
        @NotBlank @Size(max = 50) String code,
        @NotBlank @Size(max = 255) String name,
        @NotNull IndustryType industryType) {
}
