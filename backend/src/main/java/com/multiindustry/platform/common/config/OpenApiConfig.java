package com.multiindustry.platform.common.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Cấu hình OpenAPI 3 / Swagger UI kèm xác thực Bearer JWT để kiểm thử API trực tiếp.
 */
@Configuration
public class OpenApiConfig {

    private static final String BEARER_SCHEME_NAME = "bearerAuth";

    @Bean
    public OpenAPI multiIndustryOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Multi-Industry Management Platform API")
                        .version("v1")
                        .description("REST API cho nền tảng quản lý đa ngành (F&B, Bi-a, Karaoke). "
                                + "Đăng nhập tại POST /api/v1/auth/login để lấy JWT rồi bấm Authorize (Bearer)."))
                .addSecurityItem(new SecurityRequirement().addList(BEARER_SCHEME_NAME))
                .components(new Components()
                        .addSecuritySchemes(BEARER_SCHEME_NAME, new SecurityScheme()
                                .name(BEARER_SCHEME_NAME)
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")));
    }
}
