package com.multiindustry.platform.common.exception;

/**
 * Ngoại lệ ném ra khi cố tình chuyển trạng thái FSM không hợp lệ (vd: đóng phiên đã hoàn tất).
 */
public class IllegalStateTransitionException extends BusinessRuleException {

    // TODO: Bổ sung fromState, toState, entityType để phục vụ logging và audit trail
    public IllegalStateTransitionException(String message) {
        super(message);
    }
}
