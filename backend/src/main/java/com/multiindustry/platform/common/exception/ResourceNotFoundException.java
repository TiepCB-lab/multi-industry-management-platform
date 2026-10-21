package com.multiindustry.platform.common.exception;

/**
 * Ngoại lệ ném ra khi không tìm thấy tài nguyên theo ID hoặc phạm vi Tenant.
 */
public class ResourceNotFoundException extends RuntimeException {

    // TODO: Bổ sung thông tin entityName và entityId để trả về chi tiết trong ProblemDetail
    public ResourceNotFoundException(String message) {
        super(message);
    }
}
