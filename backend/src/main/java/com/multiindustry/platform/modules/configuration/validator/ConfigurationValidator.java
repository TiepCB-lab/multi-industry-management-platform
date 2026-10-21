package com.multiindustry.platform.modules.configuration.validator;

import org.springframework.stereotype.Component;

/**
 * Validator kiểm định tính toàn vẹn của bản cấu hình JSON trước khi cho phép kích hoạt ACTIVE.
 */
@Component
public class ConfigurationValidator {

    // TODO: Triển khai validate(String schemaJson): void
    // TODO: Kiểm tra không chứa trạng thái chết (deadlock / unreachable states)
    // TODO: Kiểm tra toàn bộ mã trạng thái và hành động thuộc danh mục Whitelist của backend
    // TODO: Kiểm tra tính nhất quán module (nếu bật SESSIONS thì phải có loại tài nguyên hợp lệ)
}
