package com.multiindustry.platform.modules.identity.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

/**
 * DTO nhận thông tin yêu cầu đăng nhập từ phía client.
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LoginRequest {

    @NotBlank(message = "Username không được để trống")
    private String username;

    @NotBlank(message = "Mật khẩu không được để trống")
    private String password;
}
