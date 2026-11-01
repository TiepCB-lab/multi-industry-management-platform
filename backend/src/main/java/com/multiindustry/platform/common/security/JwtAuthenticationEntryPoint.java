package com.multiindustry.platform.common.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;

import java.io.IOException;

/**
 * Xử lý khi người dùng chưa xác thực hoặc token hết hạn/không hợp lệ.
 * Trả về phản hồi lỗi chuẩn RFC 7807 ProblemDetail dưới dạng JSON.
 */
@Component
public class JwtAuthenticationEntryPoint implements AuthenticationEntryPoint {

    private static final String PROBLEM_JSON_TEMPLATE = """
            {
                "type": "https://mimp.vn/errors/unauthorized",
                "title": "Chưa xác thực",
                "status": 401,
                "detail": "Token xác thực không hợp lệ hoặc đã hết hạn.",
                "instance": "%s"
            }
            """;

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
            AuthenticationException authException) throws IOException {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType("application/problem+json;charset=UTF-8");
        response.getWriter().write(PROBLEM_JSON_TEMPLATE.formatted(request.getRequestURI()));
    }
}