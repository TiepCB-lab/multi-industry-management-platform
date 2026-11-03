package com.multiindustry.platform.modules.session.web;

import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.service.SessionService;
import com.multiindustry.platform.modules.session.web.dto.SessionResponseDto;
import com.multiindustry.platform.modules.session.web.dto.StartSessionRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/**
 * Controller xử lý các yêu cầu phiên sử dụng bàn bi-a, phòng karaoke.
 */
@RestController
@RequestMapping("/api/v1/sessions")
public class SessionController {

    private static final UUID DEMO_TENANT_ID = UUID.fromString("00000000-0000-0000-0000-000000000001");

    private final SessionService sessionService;

    public SessionController(SessionService sessionService) {
        this.sessionService = sessionService;
    }

    /**
     * Mở phiên chơi mới và gắn đơn hàng tự động.
     * Quyền: ROLE_CASHIER, ROLE_STAFF, ROLE_BRANCH_MANAGER, ROLE_BUSINESS_OWNER
     */
    @PostMapping("/start")
    @PreAuthorize("hasAnyRole('CASHIER', 'STAFF', 'BRANCH_MANAGER', 'BUSINESS_OWNER', 'SYSTEM_ADMIN')")
    public ResponseEntity<SessionResponseDto> startSession(
            @Valid @RequestBody StartSessionRequest request,
            @RequestHeader(value = "X-Tenant-Id", required = false) UUID headerTenantId) {
        UUID tenantId = resolveTenantId(headerTenantId);
        Session session = sessionService.startSession(request.resourceId(), tenantId, request.branchId());
        return ResponseEntity.status(HttpStatus.CREATED).body(SessionResponseDto.fromEntity(session));
    }

    /**
     * Kết thúc phiên chơi, tính cước giờ theo máy chủ UTC và chốt đơn chờ thanh toán.
     * Quyền: ROLE_CASHIER, ROLE_STAFF, ROLE_BRANCH_MANAGER, ROLE_BUSINESS_OWNER
     */
    @PostMapping("/{id}/end")
    @PreAuthorize("hasAnyRole('CASHIER', 'STAFF', 'BRANCH_MANAGER', 'BUSINESS_OWNER', 'SYSTEM_ADMIN')")
    public ResponseEntity<SessionResponseDto> endSession(
            @PathVariable("id") UUID id,
            @RequestHeader(value = "X-Tenant-Id", required = false) UUID headerTenantId) {
        UUID tenantId = resolveTenantId(headerTenantId);
        Session session = sessionService.endSession(id, tenantId);
        return ResponseEntity.ok(SessionResponseDto.fromEntity(session));
    }

    /**
     * Hủy phiên chơi (cho cấp quản lý).
     * Quyền: ROLE_BRANCH_MANAGER, ROLE_BUSINESS_OWNER, ROLE_SYSTEM_ADMIN
     */
    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('BRANCH_MANAGER', 'BUSINESS_OWNER', 'SYSTEM_ADMIN')")
    public ResponseEntity<SessionResponseDto> cancelSession(
            @PathVariable("id") UUID id,
            @RequestHeader(value = "X-Tenant-Id", required = false) UUID headerTenantId) {
        UUID tenantId = resolveTenantId(headerTenantId);
        Session session = sessionService.cancelSession(id, tenantId);
        return ResponseEntity.ok(SessionResponseDto.fromEntity(session));
    }

    /**
     * Xem thông tin chi tiết một phiên chơi.
     */
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('CASHIER', 'STAFF', 'BRANCH_MANAGER', 'BUSINESS_OWNER', 'SYSTEM_ADMIN')")
    public ResponseEntity<SessionResponseDto> getSession(
            @PathVariable("id") UUID id,
            @RequestHeader(value = "X-Tenant-Id", required = false) UUID headerTenantId) {
        UUID tenantId = resolveTenantId(headerTenantId);
        Session session = sessionService.getSessionById(id, tenantId);
        return ResponseEntity.ok(SessionResponseDto.fromEntity(session));
    }

    private UUID resolveTenantId(UUID headerTenantId) {
        if (headerTenantId != null) {
            return headerTenantId;
        }
        return TenantContextHolder.getContext()
                .map(TenantContext::tenantId)
                .orElse(DEMO_TENANT_ID);
    }
}
