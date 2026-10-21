package com.multiindustry.platform.common.exception;

import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Bộ xử lý ngoại lệ toàn cục chuẩn hóa phản hồi theo chuẩn RFC 7807 ProblemDetail.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    // TODO: Bắt BusinessRuleException và trả về HTTP 400 Bad Request
    // TODO: Bắt ResourceNotFoundException và trả về HTTP 404 Not Found
    // TODO: Bắt IllegalStateTransitionException và trả về HTTP 409 Conflict
    // TODO: Bắt TenantAccessDeniedException và trả về HTTP 404 Not Found (chống dò quét ID)
    // TODO: Bắt MethodArgumentNotValidException và trả về HTTP 400 kèm mảng invalidParams
    // TODO: Bắt Exception chung và trả về HTTP 500 Internal Server Error (ẩn chi tiết lỗi nhạy cảm)
}
