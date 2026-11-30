package com.multiindustry.platform.common.exception;

/**
 * Ngoại lệ ném ra khi cố tình chuyển trạng thái FSM không hợp lệ (vd: đóng phiên đã hoàn tất).
 */
public class IllegalStateTransitionException extends BusinessRuleException {

    private final String entityType;
    private final String fromState;
    private final String toState;

    public IllegalStateTransitionException(String message) {
        this(message, null, null, null);
    }

    public IllegalStateTransitionException(String message, String entityType, String fromState, String toState) {
        super("INVALID_STATE_TRANSITION", message);
        this.entityType = entityType;
        this.fromState = fromState;
        this.toState = toState;
    }

    public String getEntityType() { return entityType; }
    public String getFromState() { return fromState; }
    public String getToState() { return toState; }
}
