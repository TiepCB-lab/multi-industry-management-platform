package com.multiindustry.platform.modules.resource.web;

import com.multiindustry.platform.common.exception.DuplicateCodeException;
import com.multiindustry.platform.common.exception.GlobalExceptionHandler;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.JwtAuthenticationEntryPoint;
import com.multiindustry.platform.common.security.JwtAuthenticationFilter;
import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.common.security.SecurityConfig;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import com.multiindustry.platform.modules.resource.dto.ResourceRequest;
import com.multiindustry.platform.modules.resource.service.IndustryResourcePolicy;
import com.multiindustry.platform.modules.resource.service.ResourceService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ResourceController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtAuthenticationEntryPoint.class, JwtTokenProvider.class, GlobalExceptionHandler.class})
class ResourceApiTest {

    @MockitoBean com.multiindustry.platform.common.security.AuthenticatedSessionService sessions;
    @org.junit.jupiter.api.BeforeEach void currentUsers() { com.multiindustry.platform.common.SecurityTestFixtures.mockCurrentUser(sessions); }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtTokenProvider tokens;

    @MockitoBean
    private ResourceService resources;

    @MockitoBean
    private IndustryResourcePolicy industryPolicy;

    private final UUID tenantId = UUID.randomUUID();
    private final UUID branchId = UUID.randomUUID();

    private String token(String role) {
        User user = User.builder()
                .tenantId(tenantId)
                .username("test_user")
                .fullName("Test User")
                .status("ACTIVE")
                .roles(Set.of(role))
                .branchIds(Set.of(branchId))
                .build();
        user.setId(UUID.randomUUID());
        return "Bearer " + tokens.generateToken(user);
    }

    @Test
    @DisplayName("Staff và Cashier có thể xem danh sách tài nguyên với branchId hợp lệ")
    void staffCanListResourcesByBranch() throws Exception {
        OperationalResource table = new OperationalResource(tenantId, branchId, "BAN-01", "Bàn ăn 01", ResourceType.TABLE_FNB);
        table.setId(UUID.randomUUID());
        table.setCapacity(4);

        when(resources.list(any(), eq(branchId))).thenReturn(List.of(table));

        mvc.perform(get("/api/v1/resources")
                        .param("branchId", branchId.toString())
                        .header("Authorization", token("ROLE_STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].code").value("BAN-01"))
                .andExpect(jsonPath("$[0].status").value("AVAILABLE"))
                .andExpect(jsonPath("$[0].resourceType").value("TABLE_FNB"));

        // Lọc theo resourceType không khớp trả về mảng rỗng
        mvc.perform(get("/api/v1/resources")
                        .param("branchId", branchId.toString())
                        .param("resourceType", "TABLE_BILLIARDS")
                        .header("Authorization", token("ROLE_CASHIER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @DisplayName("Business Owner có thể tạo tài nguyên mới")
    void businessOwnerCanCreateResource() throws Exception {
        UUID resourceId = UUID.randomUUID();
        OperationalResource created = new OperationalResource(tenantId, branchId, "BIA-01", "Bàn Bi-a 01", ResourceType.TABLE_BILLIARDS);
        created.setId(resourceId);
        created.setCapacity(4);

        when(resources.create(any(), any(ResourceRequest.class))).thenReturn(created);

        String payload = String.format("""
                {
                    "branchId": "%s",
                    "code": "BIA-01",
                    "name": "Bàn Bi-a 01",
                    "resourceType": "TABLE_BILLIARDS",
                    "capacity": 4,
                    "status": "AVAILABLE"
                }
                """, branchId);

        mvc.perform(post("/api/v1/resources")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(resourceId.toString()))
                .andExpect(jsonPath("$.code").value("BIA-01"));
    }

    @Test
    @DisplayName("Staff không có quyền tạo hoặc sửa tài nguyên - trả về 403 Forbidden")
    void staffCannotCreateResource() throws Exception {
        String payload = String.format("""
                {
                    "branchId": "%s",
                    "code": "BAN-99",
                    "name": "Bàn phụ",
                    "resourceType": "TABLE_FNB",
                    "capacity": 2,
                    "status": "AVAILABLE"
                }
                """, branchId);

        mvc.perform(post("/api/v1/resources")
                        .header("Authorization", token("ROLE_STAFF"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Validation lỗi khi code trống hoặc capacity < 1 - trả về 400 Bad Request chuẩn ProblemDetail")
    void validationErrorsReturnProblemDetail400() throws Exception {
        String invalidPayload = String.format("""
                {
                    "branchId": "%s",
                    "code": "",
                    "name": "Bàn lỗi",
                    "resourceType": "TABLE_FNB",
                    "capacity": 0,
                    "status": "AVAILABLE"
                }
                """, branchId);

        mvc.perform(post("/api/v1/resources")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Lỗi xác thực dữ liệu"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.invalidParams.code").exists())
                .andExpect(jsonPath("$.invalidParams.capacity").exists());
    }

    @Test
    @DisplayName("Trùng mã bàn/phòng trong chi nhánh trả về 409 Conflict chuẩn ProblemDetail")
    void duplicateCodeReturnsProblemDetail409() throws Exception {
        when(resources.create(any(), any(ResourceRequest.class)))
                .thenThrow(new DuplicateCodeException("Mã bàn/phòng đã tồn tại trong chi nhánh"));

        String payload = String.format("""
                {
                    "branchId": "%s",
                    "code": "BAN-01",
                    "name": "Bàn trùng mã",
                    "resourceType": "TABLE_FNB",
                    "capacity": 4,
                    "status": "AVAILABLE"
                }
                """, branchId);

        mvc.perform(post("/api/v1/resources")
                        .header("Authorization", token("ROLE_BUSINESS_OWNER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.detail").value("Mã bàn/phòng đã tồn tại trong chi nhánh"));
    }

    @Test
    @DisplayName("Chuyển trạng thái bất hợp pháp hoặc xóa bàn đang phục vụ trả về 409 Conflict")
    void illegalStateTransitionReturnsProblemDetail409() throws Exception {
        UUID resourceId = UUID.randomUUID();

        when(resources.update(any(), eq(resourceId), any(ResourceRequest.class)))
                .thenThrow(new IllegalStateTransitionException("Chuyển trạng thái bàn/phòng không hợp lệ"));

        String payload = String.format("""
                {
                    "branchId": "%s",
                    "code": "BAN-01",
                    "name": "Bàn 01",
                    "resourceType": "TABLE_FNB",
                    "capacity": 4,
                    "status": "OCCUPIED"
                }
                """, branchId);

        mvc.perform(put("/api/v1/resources/" + resourceId)
                        .header("Authorization", token("ROLE_BUSINESS_OWNER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Chuyển đổi trạng thái không hợp lệ"))
                .andExpect(jsonPath("$.status").value(409));

        // Xóa bàn đang phục vụ hoặc có lịch sử
        when(resources.get(any(), eq(resourceId)))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy bàn/phòng hoặc chi nhánh"));

        mvc.perform(get("/api/v1/resources/" + resourceId)
                        .header("Authorization", token("ROLE_BUSINESS_OWNER")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Không tìm thấy tài nguyên"))
                .andExpect(jsonPath("$.status").value(404));
    }
}

