package com.multiindustry.platform.common.exception;

/**
 * Ngoại lệ cơ sở cho các vi phạm quy tắc nghiệp vụ.
 */
public class BusinessRuleException extends RuntimeException {

    private final String errorCode;

    public BusinessRuleException(String message) {
        this("BUSINESS_RULE_VIOLATION", message);
    }

    public BusinessRuleException(String message, Throwable cause) {
        super(message, cause);
        this.errorCode = "BUSINESS_RULE_VIOLATION";
    }

    public BusinessRuleException(String errorCode, String message) {
        super(message);
        this.errorCode = java.util.Objects.requireNonNull(errorCode, "errorCode is required");
    }

    public String getErrorCode() { return errorCode; }
}
