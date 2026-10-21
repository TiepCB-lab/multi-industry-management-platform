package com.multiindustry.platform.common.exception;

/**
 * Ngoại lệ ném ra khi cố truy cập trái phép vào dữ liệu của Tenant khác.
 */
public class TenantAccessDeniedException extends RuntimeException {

    // TODO: Ghi log cảnh báo bảo mật mức WARN/SECURITY_AUDIT
    public TenantAccessDeniedException(String message) {
        super(message);
    }
}
