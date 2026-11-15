package com.multiindustry.platform.modules.resource.service;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import jakarta.persistence.EntityManager;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class IndustryResourcePolicy {
    private final EntityManager entityManager;

    public IndustryResourcePolicy(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    public ResourceType allowedType(UUID tenantId) {
        var rows = entityManager.createNativeQuery("select industry_type from tenants where id = :id")
                .setParameter("id", tenantId).getResultList();
        if (rows.isEmpty()) throw new ResourceNotFoundException("Không tìm thấy doanh nghiệp");
        return switch (rows.getFirst().toString()) {
            case "FNB", "FNB_RESTAURANT" -> ResourceType.TABLE_FNB;
            case "ENTERTAINMENT_BILLIARDS" -> ResourceType.TABLE_BILLIARDS;
            case "ENTERTAINMENT_KARAOKE" -> ResourceType.ROOM_KARAOKE;
            default -> throw new BusinessRuleException("Ngành doanh nghiệp cũ chưa xác định; cần rà soát trước khi thay đổi");
        };
    }

    public void requireAllowed(UUID tenantId, ResourceType type) {
        if (allowedType(tenantId) != type) {
            throw new BusinessRuleException("Loại bàn/phòng không phù hợp ngành doanh nghiệp");
        }
    }
}
