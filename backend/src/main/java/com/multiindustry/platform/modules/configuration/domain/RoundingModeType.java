package com.multiindustry.platform.modules.configuration.domain;

/**
 * Chế độ làm tròn khối cước thời gian.
 */
public enum RoundingModeType {
    CEILING, // Làm tròn lên block tiếp theo (phổ biến nhất ngành giải trí)
    FLOOR,   // Làm tròn xuống
    HALF_UP, // Làm tròn số học chuẩn
    PRORATED // Tính tỷ lệ theo số giây thực tế
}
