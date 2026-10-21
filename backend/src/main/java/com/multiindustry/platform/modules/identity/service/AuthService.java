package com.multiindustry.platform.modules.identity.service;

import com.multiindustry.platform.modules.identity.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service xử lý xác thực, cấp phát token JWT và đăng nhập hệ thống.
 */
@Service
@Transactional
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    // TODO: Triển khai login(LoginRequestDto request): LoginResponseDto
    // TODO: Kiểm tra password băm bằng passwordEncoder.matches()
    // TODO: Sinh JWT Token chứa tenant_id, branch_ids, roles
    // TODO: Triển khai getCurrentUserProfile(UUID userId): UserProfileDto
}
