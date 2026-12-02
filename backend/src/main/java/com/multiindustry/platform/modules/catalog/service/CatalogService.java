package com.multiindustry.platform.modules.catalog.service;

import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.modules.catalog.domain.CatalogItem;
import com.multiindustry.platform.modules.catalog.dto.CatalogItemRequest;
import com.multiindustry.platform.modules.catalog.repository.CatalogItemRepository;
import java.util.List;
import java.util.UUID;
import java.sql.SQLException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class CatalogService {
    private final CatalogItemRepository items;

    public CatalogService(CatalogItemRepository items) {
        this.items = items;
    }

    @Transactional(readOnly = true)
    public List<CatalogItem> list(UUID tenantId) {
        return items.findAllByTenantId(tenantId);
    }

    @Transactional(readOnly = true)
    public CatalogItem get(UUID tenantId, UUID id) {
        return items.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy mặt hàng", "catalogItem", id));
    }

    public CatalogItem create(UUID tenantId, CatalogItemRequest request) {
        checkCode(tenantId, request.code().trim(), null);
        CatalogItem item = new CatalogItem();
        item.setTenantId(tenantId);
        apply(item, request);
        return items.saveAndFlush(item);
    }

    public CatalogItem update(UUID tenantId, UUID id, CatalogItemRequest request) {
        CatalogItem item = get(tenantId, id);
        checkCode(tenantId, request.code().trim(), id);
        apply(item, request);
        return items.saveAndFlush(item);
    }

    public void deactivate(UUID tenantId, UUID id) {
        CatalogItem item = get(tenantId, id);
        item.setIsActive(false);
        items.save(item);
    }

    public void deletePermanently(UUID tenantId, UUID id) {
        CatalogItem item = get(tenantId, id);
        try {
            items.delete(item);
            items.flush();
        } catch (DataIntegrityViolationException ex) {
            for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
                if (cause instanceof SQLException sql && "23503".equals(sql.getSQLState())) {
                    throw new IllegalStateTransitionException(
                            "Không thể xóa mặt hàng đã có trong đơn hàng. Bạn có thể ngừng kinh doanh mặt hàng này.");
                }
            }
            throw ex;
        }
    }

    private void checkCode(UUID tenantId, String code, UUID id) {
        boolean duplicate = items.findByTenantIdAndCode(tenantId, code)
                .filter(item -> !item.getId().equals(id)).isPresent();
        if (duplicate) {
            throw new DuplicateCodeException("Mã mặt hàng đã tồn tại");
        }
    }

    private static void apply(CatalogItem item, CatalogItemRequest request) {
        item.setCode(request.code().trim());
        item.setName(request.name().trim());
        item.setCategory(request.category().trim());
        item.setUnit(request.unit().trim());
        item.setBasePrice(request.basePrice());
        item.setItemType(request.itemType());
        item.setIsActive(request.isActive());
    }
}
