package com.multiindustry.platform.common.exception;

/**
 * Ngoại lệ ném ra khi không tìm thấy tài nguyên theo ID hoặc phạm vi Tenant.
 */
public class ResourceNotFoundException extends RuntimeException {

    private final String entityName;
    private final java.util.UUID entityId;

    public ResourceNotFoundException(String message) {
        this(message, null, null);
    }

    public ResourceNotFoundException(String message, String entityName, java.util.UUID entityId) {
        super(message);
        this.entityName = entityName;
        this.entityId = entityId;
    }

    public String getEntityName() { return entityName; }
    public java.util.UUID getEntityId() { return entityId; }
}
