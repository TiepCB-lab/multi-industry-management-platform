package com.multiindustry.platform.common.security;

import com.multiindustry.platform.modules.admin.service.AdminAuditService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Cấu hình bảo mật Spring Security không lưu trạng thái (Stateless Session) và
 * RBAC.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final JwtAuthenticationEntryPoint jwtAuthenticationEntryPoint;
    private final ObjectProvider<AdminAuditService> adminAuditService;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter,
            JwtAuthenticationEntryPoint jwtAuthenticationEntryPoint,
            ObjectProvider<AdminAuditService> adminAuditService) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.jwtAuthenticationEntryPoint = jwtAuthenticationEntryPoint;
        this.adminAuditService = adminAuditService;
    }

    @Bean
    @ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
    public SecurityFilterChain securityFilterChain(HttpSecurity http) {
        try {
            return http
                    // Vô hiệu hóa CSRF an toàn vì ứng dụng sử dụng JWT Stateless trên Header
                    .csrf(AbstractHttpConfigurer::disable)
                    .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                    .authorizeHttpRequests(auth -> auth
                            .requestMatchers(HttpMethod.POST, "/api/v1/auth/login").permitAll()
                            .requestMatchers("/actuator/health", "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                            .requestMatchers("/api/v1/auth/**", "/api/v1/tenants/**").authenticated()
                            .requestMatchers("/api/v1/admin/**").hasRole("SYSTEM_ADMIN")
                            .anyRequest().access((authentication, context) ->
                                    nonAdminBusinessAccess(authentication.get())))
                    .exceptionHandling(ex -> ex
                            .authenticationEntryPoint(jwtAuthenticationEntryPoint)
                            .accessDeniedHandler(this::handleAccessDenied))
                    .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                    .build();
        } catch (Exception e) {
            throw new IllegalStateException("Không thể cấu hình SecurityFilterChain", e);
        }
    }

    private static AuthorizationDecision nonAdminBusinessAccess(Authentication current) {
        boolean admin = current.getAuthorities().stream()
                .anyMatch(role -> "ROLE_SYSTEM_ADMIN".equals(role.getAuthority()));
        boolean allowed = current.isAuthenticated() && !(current instanceof AnonymousAuthenticationToken) && !admin;
        return new AuthorizationDecision(allowed);
    }

    private void handleAccessDenied(HttpServletRequest request, HttpServletResponse response,
            AccessDeniedException error) throws IOException {
        auditAdminAccessDenied(request);
        response.setStatus(403);
        response.setContentType("application/problem+json");
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write("{\"status\":403,\"title\":\"Không có quyền truy cập\"}");
    }

    private void auditAdminAccessDenied(HttpServletRequest request) {
        if (!request.getRequestURI().startsWith("/api/v1/admin")) {
            return;
        }
        AdminAuditService audit = adminAuditService.getIfAvailable();
        if (audit == null) {
            return;
        }
        var ctx = TenantContextHolder.getContext().orElse(null);
        var actorRef = ctx != null ? new AdminAuditService.ActorRef(ctx.userId(), ctx.username()) : null;
        var targetRef = new AdminAuditService.TargetRef(
                ctx != null ? ctx.tenantId() : null, "ADMIN_ENDPOINT", null);
        audit.recordOutcomeIndependent(actorRef, targetRef, "ADMIN_ACCESS_DENIED", "DENIED",
                Map.of("method", request.getMethod(), "path", request.getRequestURI()));
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }
}
