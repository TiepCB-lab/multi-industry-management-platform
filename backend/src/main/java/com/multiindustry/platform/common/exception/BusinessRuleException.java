package com.multiindustry.platform.common.exception;

/**
 * Ngoại lệ cơ sở cho các vi phạm quy tắc nghiệp vụ.
 */
public class BusinessRuleException extends RuntimeException {

    // TODO: Bổ sung mã lỗi nghiệp vụ (errorCode) chuẩn hóa
    public BusinessRuleException(String message) {
        super(message);
    }

    public BusinessRuleException(String message, Throwable cause) {
        super(message, cause);
    }
}
