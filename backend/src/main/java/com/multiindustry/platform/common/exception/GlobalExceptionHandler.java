package com.multiindustry.platform.common.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import com.multiindustry.platform.common.security.TenantContextHolder;
import java.sql.SQLException;

import java.net.URI;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;

/**
 * Bộ xử lý ngoại lệ toàn cục chuẩn hóa phản hồi theo chuẩn RFC 7807
 * ProblemDetail.
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final String TIMESTAMP = "timestamp";

    @ExceptionHandler(DuplicateCodeException.class)
    public ProblemDetail handleDuplicateCode(DuplicateCodeException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ProblemDetail handleIntegrity(DataIntegrityViolationException ex) {
        for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && "23505".equals(sql.getSQLState())) {
                String msg = sql.getMessage() != null && sql.getMessage().contains("users_username_key")
                        ? "Tên đăng nhập đã tồn tại"
                        : "Mã đã tồn tại";
                return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, msg);
            }
        }
        log.error("Lỗi toàn vẹn dữ liệu", ex);
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Đã xảy ra sự cố nội bộ hệ thống");
    }

    @ExceptionHandler({ HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class })
    public ProblemDetail handleMalformedRequest(Exception ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Dữ liệu đầu vào không hợp lệ");
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ProblemDetail handleMissingResource(NoResourceFoundException ex) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Không tìm thấy tài nguyên yêu cầu");
    }

    @ExceptionHandler(BusinessRuleException.class)
    public ProblemDetail handleBusinessRuleException(BusinessRuleException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
        problem.setTitle("Vi phạm quy tắc nghiệp vụ");
        problem.setType(URI.create("https://mimp.vn/errors/business-rule"));
        problem.setProperty("code", ex.getErrorCode());
        problem.setProperty(TIMESTAMP, OffsetDateTime.now(ZoneId.of("UTC")));
        return problem;
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ProblemDetail handleResourceNotFoundException(ResourceNotFoundException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
        problem.setTitle("Không tìm thấy tài nguyên");
        problem.setType(URI.create("https://mimp.vn/errors/resource-not-found"));
        if (ex.getEntityName() != null && ex.getEntityId() != null) {
            problem.setProperty("entityName", ex.getEntityName());
            problem.setProperty("entityId", ex.getEntityId());
        }
        problem.setProperty(TIMESTAMP, OffsetDateTime.now(ZoneId.of("UTC")));
        return problem;
    }

    @ExceptionHandler(IllegalStateTransitionException.class)
    public ProblemDetail handleIllegalStateTransitionException(IllegalStateTransitionException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, ex.getMessage());
        problem.setTitle("Chuyển đổi trạng thái không hợp lệ");
        problem.setType(URI.create("https://mimp.vn/errors/state-conflict"));
        problem.setProperty("code", ex.getErrorCode());
        if (ex.getEntityType() != null && ex.getFromState() != null && ex.getToState() != null) {
            log.warn("Invalid state transition: entityType={} fromState={} toState={}",
                    ex.getEntityType(), ex.getFromState(), ex.getToState());
        }
        problem.setProperty(TIMESTAMP, OffsetDateTime.now(ZoneId.of("UTC")));
        return problem;
    }

    /**
     * Theo ADR-007 (Defense-in-depth): Trả về 404 thay vì 403 khi truy cập trái
     * phép Tenant để chống rò rỉ ID.
     */
    @ExceptionHandler(TenantAccessDeniedException.class)
    public ProblemDetail handleTenantAccessDeniedException(TenantAccessDeniedException ex) {
        TenantContextHolder.getContext().ifPresentOrElse(
                context -> log.warn("SECURITY_AUDIT tenant_access_denied tenantId={} userId={}",
                        context.tenantId(), context.userId()),
                () -> log.warn("SECURITY_AUDIT tenant_access_denied context=absent"));
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND,
                "Không tìm thấy tài nguyên yêu cầu");
        problem.setTitle("Tài nguyên không tồn tại");
        problem.setType(URI.create("https://mimp.vn/errors/resource-not-found"));
        problem.setProperty(TIMESTAMP, OffsetDateTime.now(ZoneId.of("UTC")));
        return problem;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleValidationException(MethodArgumentNotValidException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
                "Dữ liệu đầu vào không hợp lệ");
        problem.setTitle("Lỗi xác thực dữ liệu");
        problem.setType(URI.create("https://mimp.vn/errors/validation-error"));
        problem.setProperty(TIMESTAMP, OffsetDateTime.now(ZoneId.of("UTC")));

        Map<String, String> invalidParams = new HashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            invalidParams.put(error.getField(), error.getDefaultMessage());
        }
        problem.setProperty("invalidParams", invalidParams);
        return problem;
    }

    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ProblemDetail handleAccessDeniedException(org.springframework.security.access.AccessDeniedException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.FORBIDDEN,
                "Bạn không có quyền truy cập chức năng này.");
        problem.setTitle("Truy cập bị từ chối");
        problem.setType(URI.create("https://mimp.vn/errors/forbidden"));
        problem.setProperty(TIMESTAMP, OffsetDateTime.now(ZoneId.of("UTC")));
        return problem;
    }

    @ExceptionHandler(Exception.class)
    public ProblemDetail handleGeneralException(Exception ex) {
        log.error("Lỗi không mong đợi khi xử lý request", ex);
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "Đã xảy ra sự cố nội bộ hệ thống. Vui lòng thử lại sau.");
        problem.setTitle("Lỗi máy chủ nội bộ");
        problem.setType(URI.create("https://mimp.vn/errors/internal-server-error"));
        problem.setProperty(TIMESTAMP, OffsetDateTime.now(ZoneId.of("UTC")));
        return problem;
    }
}
