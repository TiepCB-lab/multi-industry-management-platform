package com.multiindustry.platform.modules.identity.service;

import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.identity.dto.LoginRequest;
import com.multiindustry.platform.modules.identity.dto.LoginResponse;
import com.multiindustry.platform.modules.identity.dto.UserProfileResponse;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import com.multiindustry.platform.modules.tenant.domain.TenantStatus;
import com.multiindustry.platform.modules.tenant.repository.TenantRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;
import java.util.UUID;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

/**
 * Service xử lý nghiệp vụ xác thực, cấp phát token JWT và truy xuất hồ sơ tài khoản.
 */
@Service
@Transactional
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final TenantRepository tenantRepository;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            TenantRepository tenantRepository) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.tenantRepository = tenantRepository;
    }

    /**
     * Xác thực thông tin đăng nhập và cấp phát JWT access token.
     */
    @Transactional(noRollbackFor = BusinessRuleException.class)
    public LoginResponse login(LoginRequest request) {
        String username = request.getUsername() != null ? request.getUsername().trim() : "";
        User user = userRepository.findLockedByUsername(username)
                .orElseThrow(() -> new BusinessRuleException("Tài khoản hoặc mật khẩu không chính xác"));

        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw new BusinessRuleException("Tài khoản người dùng đã bị khóa hoặc ngừng kích hoạt");
        }
        if (tenantRepository.findById(user.getTenantId()).filter(t -> t.getStatus() == TenantStatus.ACTIVE).isEmpty()) {
            throw new BusinessRuleException("Doanh nghiệp không hoạt động");
        }

        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now)) {
            throw new BusinessRuleException("Tài khoản tạm khóa, vui lòng thử lại sau");
        }
        if (user.getLockedUntil() != null) {
            user.setLockedUntil(null);
            user.setFailedLoginAttempts(0);
        }
        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            user.setFailedLoginAttempts(user.getFailedLoginAttempts() + 1);
            if (user.getFailedLoginAttempts() >= 5) user.setLockedUntil(now.plusMinutes(15));
            throw new BusinessRuleException("Tài khoản hoặc mật khẩu không chính xác");
        }

        user.setFailedLoginAttempts(0);
        user.setLockedUntil(null);

        Set<UUID> branchIds = Set.copyOf(userRepository.findTenantBranchIds(user.getId(), user.getTenantId()));
        String token = jwtTokenProvider.generateToken(user, branchIds);

        return LoginResponse.builder()
                .accessToken(token)
                .tokenType("Bearer")
                .expiresIn(jwtTokenProvider.getExpirationSeconds())
                .userId(user.getId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .tenantId(user.getTenantId())
                .roles(user.getRoles())
                .branchIds(branchIds)
                .mustChangePassword(user.isMustChangePassword())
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
                .branchIds(Set.copyOf(userRepository.findTenantBranchIds(userId, tenantId)))
                .mustChangePassword(user.isMustChangePassword())
                .build();
    }
}
