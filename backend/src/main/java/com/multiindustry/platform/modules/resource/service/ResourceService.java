package com.multiindustry.platform.modules.resource.service;

import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Service quản lý tài nguyên bàn ăn, bàn bi-a, phòng karaoke.
 */
@Service
@Transactional
public class ResourceService {

    private final OperationalResourceRepository resourceRepository;

    public ResourceService(OperationalResourceRepository resourceRepository) {
        this.resourceRepository = resourceRepository;
    }

    // TODO: Triển khai getResourcesByBranch(UUID tenantId, UUID branchId)
    // TODO: Triển khai lockAndOccupyResource(UUID resourceId, UUID sessionId, UUID tenantId)
    // TODO: Triển khai releaseResource(UUID resourceId, UUID tenantId)
    // TODO: Triển khai setMaintenanceStatus(UUID resourceId, UUID tenantId, boolean maintenance)
}
