package com.multiindustry.platform.modules.session.web.dto;

import jakarta.validation.constraints.NotNull;
import java.io.Serializable;
import java.util.UUID;

/**
 * Yêu cầu mở phiên sử dụng bàn bi-a / phòng karaoke.
 */
public record StartSessionRequest(
        @NotNull(message = "resourceId không được để trống")
        UUID resourceId,
        UUID branchId,
        String customerName
) implements Serializable {}
