package com.multiindustry.platform.modules.identity.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.Set;
import java.util.UUID;

/**
 * Thực thể Người dùng (User) - Quản lý tài khoản, mật khẩu băm BCrypt và vai trò.
 */
@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    // TODO: Khai báo tenantId (UUID, NOT NULL)
    // TODO: Khai báo username (VARCHAR 100, UNIQUE, NOT NULL)
    // TODO: Khai báo passwordHash (VARCHAR 255, NOT NULL)
    // TODO: Khai báo fullName (VARCHAR 255, NOT NULL)
    // TODO: Khai báo email (VARCHAR 255)
    // TODO: Khai báo status (VARCHAR 20, DEFAULT ACTIVE)
    // TODO: Khai báo quan hệ @ElementCollection cho roles (user_roles table)
    // TODO: Khai báo quan hệ @ElementCollection cho branchIds (user_branches table)
    // TODO: Khai báo các hàm getter, setter, constructor
}
