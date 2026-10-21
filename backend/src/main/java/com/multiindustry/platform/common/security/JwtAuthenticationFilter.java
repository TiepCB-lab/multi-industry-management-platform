package com.multiindustry.platform.common.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Filter chặn mọi HTTP request để trích xuất JWT Token, giải mã claims và thiết lập TenantContext.
 */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        
        // TODO: Trích xuất Bearer token từ Header Authorization
        // TODO: Validate chữ ký và thời hạn của JWT Token
        // TODO: Trích xuất tenant_id, branch_ids, user_id, roles từ claims
        // TODO: Đưa dữ liệu vào TenantContextHolder và SecurityContextHolder
        // TODO: Bọc try-finally để đảm bảo TenantContextHolder.clear() được gọi khi kết thúc request
        filterChain.doFilter(request, response);
    }
}
