package com.multiindustry.platform.common;

import static org.junit.jupiter.api.Assertions.*;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.multiindustry.platform.common.domain.TenantBranchScope;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.GlobalExceptionHandler;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

class CommonErrorHandlingTest {
    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void scopeRequiresTenantAndMatchesOnlyItsBranch() {
        UUID branch = UUID.randomUUID();
        assertThrows(NullPointerException.class, () -> new TenantBranchScope(null, branch));
        var scope = new TenantBranchScope(UUID.randomUUID(), branch);
        assertTrue(scope.hasBranchScope(branch));
        assertFalse(scope.hasBranchScope(null));
        assertFalse(scope.hasBranchScope(UUID.randomUUID()));
        assertFalse(new TenantBranchScope(UUID.randomUUID(), null).hasBranchScope(branch));
    }

    @Test
    void problemDetailsKeepExistingStatusesAndExposeOnlyExplicitMetadata() {
        var business = handler.handleBusinessRuleException(new BusinessRuleException("Sai dữ liệu"));
        assertEquals(400, business.getStatus());
        assertEquals("BUSINESS_RULE_VIOLATION", business.getProperties().get("code"));
        var custom = handler.handleBusinessRuleException(new BusinessRuleException("PRICE_INVALID", "Sai giá"));
        assertEquals("PRICE_INVALID", custom.getProperties().get("code"));

        var hidden = handler.handleResourceNotFoundException(new ResourceNotFoundException("Không tìm thấy"));
        assertEquals(404, hidden.getStatus());
        assertFalse(hidden.getProperties().containsKey("entityId"));
        UUID requested = UUID.randomUUID();
        var detailed = handler.handleResourceNotFoundException(new ResourceNotFoundException("Không tìm thấy", "catalogItem", requested));
        assertEquals(requested, detailed.getProperties().get("entityId"));
        assertEquals("catalogItem", detailed.getProperties().get("entityName"));

        var conflict = handler.handleIllegalStateTransitionException(
                new IllegalStateTransitionException("Sai trạng thái", "Session", "COMPLETED", "CANCELLED"));
        assertEquals(409, conflict.getStatus());
        assertEquals("INVALID_STATE_TRANSITION", conflict.getProperties().get("code"));
        assertFalse(conflict.getProperties().containsKey("fromState"));
    }

    @Test
    void tenantDenialLogsOnlyStructuredContextAndPreservesGeneric404() {
        Logger logger = (Logger) LoggerFactory.getLogger(GlobalExceptionHandler.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        UUID tenant = UUID.randomUUID();
        UUID user = UUID.randomUUID();
        try {
            TenantContextHolder.setContext(new TenantContext(tenant, List.of(), null, user, "private-user", List.of()));
            var problem = handler.handleTenantAccessDeniedException(new TenantAccessDeniedException("secret-message"));
            assertEquals(404, problem.getStatus());
            assertFalse(problem.getDetail().contains("secret-message"));
            assertEquals(1, appender.list.size());
            var event = appender.list.getFirst();
            assertEquals(Level.WARN, event.getLevel());
            assertTrue(event.getFormattedMessage().contains(tenant.toString()));
            assertTrue(event.getFormattedMessage().contains(user.toString()));
            assertFalse(event.getFormattedMessage().contains("secret-message"));
            assertFalse(event.getFormattedMessage().contains("private-user"));
        } finally {
            TenantContextHolder.clear();
            logger.detachAppender(appender);
            appender.stop();
        }
    }
}
