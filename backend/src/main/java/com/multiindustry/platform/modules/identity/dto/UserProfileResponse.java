package com.multiindustry.platform.modules.identity.dto;

import lombok.*;
import java.util.Set;
import java.util.UUID;

/**
 * DTO trả về thông tin hồ sơ của người dùng hiện tại (Current User Profile).
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserProfileResponse {

    private UUID userId;

    private String username;

    private String fullName;

    private String email;

    private String status;

    private UUID tenantId;

    private Set<String> roles;

    private Set<UUID> branchIds;

    private boolean mustChangePassword;
}
