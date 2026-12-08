package com.multiindustry.platform.common.security;

import java.nio.charset.StandardCharsets;
import java.util.Set;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@Profile({"production", "prod"})
public class ProductionSecurityGuard implements InitializingBean {
    private final JdbcTemplate db;
    private final String jwtSecret;

    public ProductionSecurityGuard(JdbcTemplate db, @Value("${jwt.secret}") String jwtSecret) {
        this.db = db;
        this.jwtSecret = jwtSecret;
    }

    @Override
    public void afterPropertiesSet() {
        if (jwtSecret == null || jwtSecret.getBytes(StandardCharsets.UTF_8).length < 32 || Set.of(
                "local_development_secret_change_before_deployment_256_bits_minimum",
                "your_super_secret_jwt_key_at_least_256_bits_long_for_hmac_sha256").contains(jwtSecret)) {
            throw new IllegalStateException("Production requires a unique JWT secret");
        }
        Integer activeDemo = db.queryForObject("""
                SELECT count(*) FROM users WHERE UPPER(status) = 'ACTIVE' AND id IN (
                    'a0000000-0000-0000-0000-000000000001'::uuid,
                    'a0000000-0000-0000-0000-000000000002'::uuid,
                    '33333333-0000-000a-0001-000000000001'::uuid,
                    '33333333-0001-000a-0001-000000000001'::uuid,
                    '33333333-0001-000a-0002-000000000002'::uuid,
                    '33333333-0001-000a-0003-000000000003'::uuid,
                    '33333333-0002-000a-0001-000000000001'::uuid,
                    '33333333-0002-000a-0002-000000000002'::uuid,
                    '33333333-0002-000a-0003-000000000003'::uuid,
                    '33333333-0003-000a-0001-000000000001'::uuid,
                    '33333333-0003-000a-0002-000000000002'::uuid,
                    '33333333-0003-000a-0003-000000000003'::uuid)
                """, Integer.class);
        if (activeDemo == null || activeDemo > 0) {
            throw new IllegalStateException("Production cannot start while seeded demo accounts are active");
        }
    }
}
