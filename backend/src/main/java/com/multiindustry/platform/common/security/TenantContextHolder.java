package com.multiindustry.platform.common.security;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;

import java.util.Optional;
import java.util.UUID;

/**
 * Trình nắm giữ ngữ cảnh Tenant trong ThreadLocal phục vụ cách ly dữ liệu giữa các luồng xử lý request.
 */
public final class TenantContextHolder {

    private static final ThreadLocal<TenantContext> CONTEXT = new ThreadLocal<>();

    private TenantContextHolder() {}

    public static void setContext(TenantContext context) {
        CONTEXT.set(context);
    }

    public static Optional<TenantContext> getContext() {
        return Optional.ofNullable(CONTEXT.get());
    }

    public static UUID getRequiredTenantId() {
        return getContext()
                .map(TenantContext::tenantId)
                .orElseThrow(() -> new TenantAccessDeniedException("Không xác định được ngữ cảnh tenant của yêu cầu"));
    }

    public static void clear() {
        CONTEXT.remove();
    }
}
