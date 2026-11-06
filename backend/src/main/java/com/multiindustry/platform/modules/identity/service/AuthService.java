package com.multiindustry.platform.modules.identity.service;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.identity.dto.LoginRequest;
import com.multiindustry.platform.modules.identity.dto.LoginResponse;
import com.multiindustry.platform.modules.identity.dto.UserProfileResponse;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;
import java.util.UUID;

/**
 * Service xử lý nghiệp vụ xác thực, cấp phát token JWT và truy xuất hồ sơ tài khoản.
 */
@Service
@Transactional
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    /**
     * Xác thực thông tin đăng nhập và cấp phát JWT access token.
     */
    @Transactional(readOnly = true)
    public LoginResponse login(LoginRequest request) {
        String username = request.getUsername() != null ? request.getUsername().trim() : "";
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new BusinessRuleException("Tài khoản hoặc mật khẩu không chính xác"));

        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw new BusinessRuleException("Tài khoản người dùng đã bị khóa hoặc ngừng kích hoạt");
        }

        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new BusinessRuleException("Tài khoản hoặc mật khẩu không chính xác");
        }

        String token = jwtTokenProvider.generateToken(user);

        return LoginResponse.builder()
                .accessToken(token)
                .tokenType("Bearer")
                .expiresIn(jwtTokenProvider.getExpirationSeconds())
                .userId(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .tenantId(user.getTenantId())
                .roles(user.getRoles())
                .branchIds(user.getBranchIds())
                .build();
    }

    /**
     * Lấy thông tin hồ sơ của người dùng trong phạm vi Tenant.
     */
    @Transactional(readOnly = true)
    public UserProfileResponse getCurrentUserProfile(UUID userId, UUID tenantId) {
        User user = userRepository.findByIdAndTenantId(userId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thông tin tài khoản người dùng"));

        return UserProfileResponse.builder()
                .userId(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .status(user.getStatus())
                .tenantId(user.getTenantId())
                .roles(Set.copyOf(user.getRoles()))
                .branchIds(Set.copyOf(user.getBranchIds()))
                .build();
    }
}
