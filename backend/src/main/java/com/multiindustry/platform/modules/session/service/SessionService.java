package com.multiindustry.platform.modules.session.service;

import com.multiindustry.platform.modules.session.repository.SessionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Service điều phối mở/kết thúc phiên chơi, tính cước giờ và liên kết đơn hàng.
 */
@Service
@Transactional
public class SessionService {

    private final SessionRepository sessionRepository;

    public SessionService(SessionRepository sessionRepository) {
        this.sessionRepository = sessionRepository;
    }

    // TODO: Triển khai startSession(UUID resourceId, UUID tenantId, UUID branchId)
    //       1. Khóa bi quan Resource bằng findByIdAndTenantIdForUpdate
    //       2. Kiểm tra status == AVAILABLE
    //       3. Tạo bản ghi Session (ACTIVE)
    //       4. Gọi OrderService tạo Order mở (OPEN)
    //       5. Cập nhật Resource sang OCCUPIED
    // TODO: Triển khai endSession(UUID sessionId, UUID tenantId)
    //       1. Lấy thời gian server hiện tại
    //       2. Tính cước giờ theo TimeBasedPricingStrategy
    //       3. Cập nhật Session sang COMPLETED
    //       4. Gán cước giờ vào Order liên kết và chuyển Order sang PENDING_PAYMENT
    // TODO: Triển khai cancelSession(UUID sessionId, UUID tenantId) (Quản lý duyệt)
}
