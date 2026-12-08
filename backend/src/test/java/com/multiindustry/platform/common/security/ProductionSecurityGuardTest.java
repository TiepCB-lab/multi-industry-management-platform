package com.multiindustry.platform.common.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class ProductionSecurityGuardTest {
    @Test
    void rejectsDefaultJwtSecretAndActiveDemoAccounts() {
        JdbcTemplate db = mock(JdbcTemplate.class);
        when(db.queryForObject(anyString(), eq(Integer.class))).thenReturn(0);
        assertThrows(IllegalStateException.class, () -> new ProductionSecurityGuard(db, "local_development_secret_change_before_deployment_256_bits_minimum").afterPropertiesSet());
        when(db.queryForObject(anyString(), eq(Integer.class))).thenReturn(1);
        assertThrows(IllegalStateException.class, () -> new ProductionSecurityGuard(db, "a-unique-test-secret-that-is-longer-than-32-bytes").afterPropertiesSet());
        when(db.queryForObject(anyString(), eq(Integer.class))).thenReturn(0);
        assertDoesNotThrow(() -> new ProductionSecurityGuard(db, "a-unique-test-secret-that-is-longer-than-32-bytes").afterPropertiesSet());
    }
}
