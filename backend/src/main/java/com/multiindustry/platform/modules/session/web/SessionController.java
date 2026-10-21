package com.multiindustry.platform.modules.session.web;

import com.multiindustry.platform.modules.session.service.SessionService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/**
 * Controller cung cấp REST API mở phiên, kết thúc phiên và tính cước giờ.
 */
@RestController
@RequestMapping("/api/v1/sessions")
public class SessionController {

    private final SessionService sessionService;

    public SessionController(SessionService sessionService) {
        this.sessionService = sessionService;
    }

    // TODO: Định nghĩa POST /api/v1/sessions/start (ROLE_CASHIER, ROLE_STAFF, ROLE_BRANCH_MANAGER)
    // TODO: Định nghĩa POST /api/v1/sessions/{id}/end (ROLE_CASHIER, ROLE_STAFF, ROLE_BRANCH_MANAGER)
    // TODO: Định nghĩa POST /api/v1/sessions/{id}/cancel (ROLE_BRANCH_MANAGER, ROLE_BUSINESS_OWNER)
}
