package com.multiindustry.platform.modules.session.web.dto;

import com.multiindustry.platform.modules.session.domain.Session;
import com.multiindustry.platform.modules.session.domain.SessionStatus;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * DTO phản hồi thông tin phiên sử dụng.
 */
public record SessionResponseDto(
        UUID id,
        UUID tenantId,
        UUID branchId,
        UUID resourceId,
        UUID orderId,
        UUID pricingPolicyId,
        String pricingSnapshot,
        OffsetDateTime startTime,
        OffsetDateTime endTime,
        int durationMinutes,
        Long elapsedSeconds,
        BigDecimal timeCharge,
        SessionStatus status,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) implements Serializable {

    public static SessionResponseDto fromEntity(Session session) {
        if (session == null) {
            return null;
        }
        return new SessionResponseDto(
                session.getId(),
                session.getTenantId(),
                session.getBranchId(),
                session.getResourceId(),
                session.getOrderId(),
                session.getPricingPolicyId(),
                session.getPricingSnapshot(),
                session.getStartTime(),
                session.getEndTime(),
                session.getDurationMinutes(),
                session.getEndTime() == null ? null : Duration.between(session.getStartTime(), session.getEndTime()).getSeconds(),
                session.getTimeCharge(),
                session.getStatus(),
                session.getCreatedAt(),
                session.getUpdatedAt()
        );
    }
}
