package com.multiindustry.platform.modules.identity.dto;

import lombok.*;
import java.util.Set;
import java.util.UUID;

/**
 * DTO trả về kết quả đăng nhập kèm theo JWT Access Token và thông tin ngữ cảnh người dùng.
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class LoginResponse {

    private String accessToken;

    @Builder.Default
    private String tokenType = "Bearer";

    private long expiresIn;

    private UUID userId;

    private String username;

    private String fullName;

    private UUID tenantId;

    private Set<String> roles;

    private Set<UUID> branchIds;

    private boolean mustChangePassword;
}
