package com.multiindustry.platform.modules.configuration.web;

import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.configuration.domain.PricingPolicy;
import com.multiindustry.platform.modules.configuration.domain.PricingStrategyType;
import com.multiindustry.platform.modules.configuration.domain.RoundingModeType;
import com.multiindustry.platform.modules.configuration.repository.PricingPolicyRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/pricing-policies")
public class PricingPolicyController {
    private final PricingPolicyRepository policies;

    public PricingPolicyController(PricingPolicyRepository policies) { this.policies = policies; }

    @GetMapping
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
    @Transactional(readOnly = true)
    public List<Policy> list() {
        return policies.findAllByTenantId(TenantContextHolder.getRequiredTenantId()).stream()
                .filter(p -> p.getStrategyType() == PricingStrategyType.TIME_BASED).map(Policy::from).toList();
    }

    @PostMapping
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    @Transactional
    public Policy create(@Valid @RequestBody Input input) {
        PricingPolicy policy = new PricingPolicy(TenantContextHolder.getRequiredTenantId(), input.name().trim(),
                PricingStrategyType.TIME_BASED, input.ratePerUnit());
        return save(policy, input);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    @Transactional
    public Policy update(@PathVariable UUID id, @Valid @RequestBody Input input) {
        return save(findTimePolicy(id), input);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    @Transactional
    public Policy updateStatus(@PathVariable UUID id, @Valid @RequestBody StatusInput input) {
        PricingPolicy policy = findTimePolicy(id);
        policy.setActive(input.active());
        policy.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return Policy.from(policies.saveAndFlush(policy));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('BUSINESS_OWNER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@PathVariable UUID id) {
        PricingPolicy policy = findTimePolicy(id);
        try {
            policies.delete(policy);
            policies.flush();
        } catch (DataIntegrityViolationException ex) {
            for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
                if (cause instanceof SQLException sql && "23503".equals(sql.getSQLState())) {
                    throw new IllegalStateTransitionException(
                            "Không thể xóa bảng giá đã được dùng trong phiên hoặc gắn với bàn/phòng. Bạn có thể ngừng hoạt động bảng giá này.");
                }
            }
            throw ex;
        }
    }

    private PricingPolicy findTimePolicy(UUID id) {
        return policies.findByIdAndTenantId(id, TenantContextHolder.getRequiredTenantId())
                .filter(p -> p.getStrategyType() == PricingStrategyType.TIME_BASED)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bảng giá"));
    }

    private Policy save(PricingPolicy policy, Input input) {
        policy.setName(input.name().trim());
        policy.setUnitDurationMinutes(input.unitDurationMinutes());
        policy.setMinimumDurationMinutes(input.minimumDurationMinutes());
        policy.setRatePerUnit(input.ratePerUnit());
        policy.setRoundingMode(input.roundingMode());
        policy.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return Policy.from(policies.saveAndFlush(policy));
    }

    public record Input(@NotBlank @Size(max = 100) String name,
            @NotNull @Min(1) @Max(10080) Integer unitDurationMinutes,
            @NotNull @Min(0) @Max(10080) Integer minimumDurationMinutes,
            @NotNull @DecimalMin("0") @Digits(integer = 13, fraction = 2) BigDecimal ratePerUnit,
            @NotNull RoundingModeType roundingMode) { }

    public record StatusInput(@NotNull Boolean active) { }

    public record Policy(UUID id, String name, int unitDurationMinutes, int minimumDurationMinutes,
            BigDecimal ratePerUnit, RoundingModeType roundingMode, boolean active) {
        static Policy from(PricingPolicy p) {
            return new Policy(p.getId(), p.getName(), p.getUnitDurationMinutes(), p.getMinimumDurationMinutes(),
                    p.getRatePerUnit(), p.getRoundingMode(), p.isActive());
        }
    }
}
