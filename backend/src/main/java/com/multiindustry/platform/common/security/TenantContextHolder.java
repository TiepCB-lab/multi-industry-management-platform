package com.multiindustry.platform.common.security;

import java.util.Optional;
import java.util.UUID;

/**
 * Trình nắm giữ ngữ cảnh Tenant trong ThreadLocal / ScopedValue phục vụ cách ly dữ liệu.
 */
public final class TenantContextHolder {

    private static final ThreadLocal<TenantContext> CONTEXT = new ThreadLocal<>();

    private TenantContextHolder() {}

    // TODO: Triển khai setContext(TenantContext context)
    // TODO: Triển khai getContext(): Optional<TenantContext>
    // TODO: Triển khai getRequiredTenantId(): UUID (ném TenantAccessDeniedException nếu rỗng)
    // TODO: Triển khai clear() trong finally block của Filter
}
