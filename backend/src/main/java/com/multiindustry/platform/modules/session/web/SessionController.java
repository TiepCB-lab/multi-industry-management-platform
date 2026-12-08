package com.multiindustry.platform.modules.session.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.session.domain.SessionStatus;
import com.multiindustry.platform.modules.session.service.SessionService;
import com.multiindustry.platform.modules.session.web.dto.SessionResponseDto;
import com.multiindustry.platform.modules.session.web.dto.StartSessionRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sessions")
public class SessionController {
    private final SessionService sessions;
    public SessionController(SessionService sessions) { this.sessions = sessions; }

    @PostMapping("/start")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('CASHIER','STAFF','BRANCH_MANAGER','BUSINESS_OWNER')")
    public SessionResponseDto startSession(@Valid @RequestBody StartSessionRequest request) {
        return SessionResponseDto.fromEntity(sessions.startSession(request.resourceId(), request.pricingPolicyId(), context(), request.branchId()));
    }

    @PostMapping("/{id}/end")
    @PreAuthorize("hasAnyRole('CASHIER','STAFF','BRANCH_MANAGER','BUSINESS_OWNER')")
    public SessionResponseDto endSession(@PathVariable UUID id) {
        return SessionResponseDto.fromEntity(sessions.endSession(id, context()));
    }

    @PostMapping("/{id}/transfer")
    @PreAuthorize("hasAnyRole('CASHIER','STAFF','BRANCH_MANAGER','BUSINESS_OWNER')")
    public SessionResponseDto transferSession(@PathVariable UUID id, @Valid @RequestBody TransferSessionRequest request) {
        return SessionResponseDto.fromEntity(sessions.transferSession(id, request.targetResourceId(), request.pricingPolicyId(), context()));
    }

    @GetMapping("/order/{orderId}")
    @PreAuthorize("hasAnyRole('CASHIER','STAFF','BRANCH_MANAGER','BUSINESS_OWNER')")
    public List<SessionResponseDto> listByOrder(@PathVariable UUID orderId) {
        return sessions.listSessionsByOrder(orderId, context()).stream()
                .map(SessionResponseDto::fromEntity)
                .toList();
    }

    public record TransferSessionRequest(@NotNull UUID targetResourceId, UUID pricingPolicyId) { }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('BRANCH_MANAGER','BUSINESS_OWNER')")
    public SessionResponseDto cancelSession(@PathVariable UUID id) {
        return SessionResponseDto.fromEntity(sessions.cancelSession(id, context()));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('CASHIER','STAFF','BRANCH_MANAGER','BUSINESS_OWNER')")
    public List<SessionResponseDto> listSessions(
            @RequestParam UUID branchId,
            @RequestParam(required = false) SessionStatus status,
            @RequestParam(required = false) List<SessionStatus> statuses,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Integer limit) {
        var filter = new SessionService.SessionListFilter(status, statuses, from, to, limit);
        return sessions.listSessions(branchId, filter, context()).stream()
                .map(SessionResponseDto::fromEntity)
                .toList();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('CASHIER','STAFF','BRANCH_MANAGER','BUSINESS_OWNER')")
    public SessionResponseDto getSession(@PathVariable UUID id) {
        return SessionResponseDto.fromEntity(sessions.getSessionById(id, context()));
    }

    private static TenantContext context() {
        return TenantContextHolder.getContext().filter(value -> value.tenantId() != null)
                .orElseThrow(() -> new TenantAccessDeniedException("Không xác định tenant"));
    }
}
