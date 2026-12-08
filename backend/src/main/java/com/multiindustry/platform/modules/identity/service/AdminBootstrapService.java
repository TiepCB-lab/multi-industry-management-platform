package com.multiindustry.platform.modules.identity.service;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminBootstrapService {
    private final JdbcTemplate db;
    private final PasswordEncoder passwords;

    public AdminBootstrapService(JdbcTemplate db, PasswordEncoder passwords) {
        this.db = db;
        this.passwords = passwords;
    }

    @Transactional
    public boolean createFirstAdmin(String username, String fullName, String password) {
        if (username == null || username.isBlank() || username.trim().length() > 100 ||
                fullName == null || fullName.isBlank() || fullName.trim().length() > 255 ||
                password == null || password.length() < 12 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("Thông tin khởi tạo không hợp lệ");
        }
        db.execute("SELECT pg_advisory_xact_lock(7553371142)");
        Integer existing = db.queryForObject("SELECT count(*) FROM users u JOIN user_roles r ON r.user_id=u.id WHERE r.role IN ('ROLE_SYSTEM_ADMIN','SYSTEM_ADMIN') AND (u.id <> 'a0000000-0000-0000-0000-000000000001'::uuid OR UPPER(u.status)='ACTIVE')", Integer.class);
        if (existing == null || existing != 0) return false;
        UUID tenant = db.queryForObject("SELECT id FROM tenants WHERE is_system", UUID.class);
        UUID user = UUID.randomUUID();
        db.update("INSERT INTO users(id,tenant_id,username,password_hash,full_name,status) VALUES (?,?,?,?,?,'ACTIVE')", user, tenant, username.trim(), passwords.encode(password), fullName.trim());
        db.update("INSERT INTO user_roles(user_id,role) VALUES (?,'ROLE_SYSTEM_ADMIN')", user);
        return true;
    }
}
