package com.multiindustry.platform.modules.management;

import com.multiindustry.platform.common.exception.*;
import com.multiindustry.platform.common.security.*;
import com.multiindustry.platform.modules.catalog.dto.CatalogItemRequest;
import com.multiindustry.platform.modules.catalog.service.CatalogService;
import com.multiindustry.platform.modules.catalog.web.CatalogController;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.tenant.domain.*;
import com.multiindustry.platform.modules.tenant.service.*;
import com.multiindustry.platform.modules.tenant.web.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import java.util.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers={TenantController.class,BranchController.class,CatalogController.class})
@Import({SecurityConfig.class,JwtAuthenticationFilter.class,JwtAuthenticationEntryPoint.class,JwtTokenProvider.class,GlobalExceptionHandler.class})
class ManagementApiTest {
 private static final String AUTH_HEADER = "Authorization";
 private static final String TENANTS_PATH = "/api/v1/tenants";
 private static final String CATALOG_ITEMS_PATH = "/api/v1/catalog/items";

 @MockitoBean AuthenticatedSessionService sessions;
 @org.junit.jupiter.api.BeforeEach void currentUsers() { com.multiindustry.platform.common.SecurityTestFixtures.mockCurrentUser(sessions); }
 @Autowired MockMvc mvc; @Autowired JwtTokenProvider tokens;
 @MockitoBean TenantService tenants; @MockitoBean BranchService branches; @MockitoBean CatalogService items;
 final UUID tenant=UUID.randomUUID(), branch=UUID.randomUUID();
 String token(String role) { var user=User.builder().tenantId(tenant).username("test").fullName("Test").status("ACTIVE").roles(Set.of(role)).branchIds(Set.of(branch)).build(); user.setId(UUID.randomUUID()); return "Bearer "+tokens.generateToken(user); }
 @Test void tenantCreationRequiresAdminAndValidBody() throws Exception {
  var user=token("ROLE_SYSTEM_ADMIN"); var t=Tenant.builder().code("A").name("Business").industryType(IndustryType.FNB_RESTAURANT).status(TenantStatus.ACTIVE).build(); t.setId(UUID.randomUUID());
  when(tenants.create(any())).thenReturn(t);
  mvc.perform(post(TENANTS_PATH).header(AUTH_HEADER,user).contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"A\",\"name\":\"Business\",\"industryType\":\"FNB_RESTAURANT\"}")) .andExpect(status().isCreated());
  mvc.perform(post(TENANTS_PATH).header(AUTH_HEADER,user).contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"\",\"name\":\"Business\",\"industryType\":\"FNB_RESTAURANT\"}")) .andExpect(status().isBadRequest());
  mvc.perform(post(TENANTS_PATH).header(AUTH_HEADER,token("ROLE_STAFF")).contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"A\",\"name\":\"Business\",\"industryType\":\"FNB_RESTAURANT\"}")) .andExpect(status().isForbidden());
 }
 @Test void managerSeesOnlyAssignedBranches() throws Exception {
  Branch a=Branch.builder().tenantId(tenant).code("A").name("A").isActive(true).build();a.setId(branch);
  Branch b=Branch.builder().tenantId(tenant).code("B").name("B").isActive(true).build();b.setId(UUID.randomUUID());
  when(branches.list(tenant)).thenReturn(List.of(a,b));
  mvc.perform(get("/api/v1/branches").header(AUTH_HEADER,token("ROLE_BRANCH_MANAGER"))).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].id").value(branch.toString()));
  mvc.perform(get("/api/v1/branches/"+b.getId()).header(AUTH_HEADER,token("ROLE_BRANCH_MANAGER"))).andExpect(status().isNotFound());
  verify(branches,never()).get(any(),any());
 }
 @Test void catalogChecksRolePriceAndTenant() throws Exception {
  String owner=token("ROLE_BUSINESS_OWNER"); String bad="{\"code\":\"A\",\"name\":\"Tea\",\"category\":\"Drink\",\"unit\":\"cup\",\"basePrice\":-1,\"itemType\":\"PRODUCT\",\"isActive\":true}";
  mvc.perform(post(CATALOG_ITEMS_PATH).header(AUTH_HEADER,owner).contentType(MediaType.APPLICATION_JSON).content(bad)).andExpect(status().isBadRequest());
  mvc.perform(post(CATALOG_ITEMS_PATH).header(AUTH_HEADER,token("ROLE_STAFF")).contentType(MediaType.APPLICATION_JSON).content(bad.replace("-1", "1"))).andExpect(status().isForbidden());
  UUID otherId=UUID.randomUUID(); when(items.get(tenant,otherId)).thenThrow(new ResourceNotFoundException("Không tìm thấy", "catalogItem", otherId));
  mvc.perform(get(CATALOG_ITEMS_PATH + "/" + otherId).header(AUTH_HEADER,owner)).andExpect(status().isNotFound())
   .andExpect(jsonPath("$.entityName").value("catalogItem")).andExpect(jsonPath("$.entityId").value(otherId.toString()));
  verify(items).get(tenant,otherId);
 }
 @Test void duplicateCodeReturnsConflict() throws Exception {
  when(items.create(eq(tenant),any(CatalogItemRequest.class))).thenThrow(new DuplicateCodeException("Mã mặt hàng đã tồn tại"));
  String body="{\"code\":\"A\",\"name\":\"Tea\",\"category\":\"Drink\",\"unit\":\"cup\",\"basePrice\":100,\"itemType\":\"PRODUCT\",\"isActive\":true}";
  mvc.perform(post(CATALOG_ITEMS_PATH).header(AUTH_HEADER,token("ROLE_BUSINESS_OWNER")).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isConflict());
 }
}
