package com.multiindustry.platform.modules.management;

import com.multiindustry.platform.common.security.JwtTokenProvider;
import com.multiindustry.platform.modules.identity.domain.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;
import java.util.Set;
import java.util.UUID;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named="MIMP_TEST_POSTGRES_URL", matches=".+")
// Set MIMP_TEST_POSTGRES_URL only to a disposable database: this test writes rows.
class ManagementPostgresIntegrationTest {
 @Autowired MockMvc mvc;
 @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
 @Autowired JwtTokenProvider tokens;
 private final JsonMapper json = JsonMapper.builder().build();
 @DynamicPropertySource static void database(DynamicPropertyRegistry props) {
  props.add("spring.datasource.url", () -> System.getenv("MIMP_TEST_POSTGRES_URL"));
  props.add("spring.datasource.username", () -> System.getenv("MIMP_TEST_POSTGRES_USER"));
  props.add("spring.datasource.password", () -> System.getenv("MIMP_TEST_POSTGRES_PASSWORD"));
 }
 String token(UUID tenant, String role, Set<UUID> branches) {
  User user=User.builder().tenantId(tenant).username("integration").fullName("Integration").status("ACTIVE").roles(Set.of(role)).branchIds(branches).build();
  user.setId(UUID.randomUUID()); com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(jdbc,user); return "Bearer "+tokens.generateToken(user);
 }
 String tenantBody(String code) { return "{\"code\":\""+code+"\",\"name\":\"Test\",\"industryType\":\"FNB_RESTAURANT\"}"; }
 String branchBody(String code) { return "{\"code\":\""+code+"\",\"name\":\"Branch\",\"isActive\":true}"; }
 String itemBody(String code, String price, String name) { return "{\"code\":\""+code+"\",\"name\":\""+name+"\",\"category\":\"Drink\",\"unit\":\"cup\",\"basePrice\":"+price+",\"itemType\":\"PRODUCT\",\"isActive\":true}"; }
 String id(String body) { return json.readTree(body).get("id").asString(); }
 @Test void permanentCatalogDeletionEnforcesScopeAndPreservesOrders() throws Exception {
  UUID tenant=UUID.randomUUID(), otherTenant=UUID.randomUUID(), branch=UUID.randomUUID();
  jdbc.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE')",tenant,tenant.toString(),"Catalog test");
  jdbc.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE')",otherTenant,otherTenant.toString(),"Other tenant");
  jdbc.update("INSERT INTO branches(id,tenant_id,code,name,is_active) VALUES (?,?,?,? ,true)",branch,tenant,"MAIN","Main");
  String owner=token(tenant,"ROLE_BUSINESS_OWNER",Set.of(branch));
  String staff=token(tenant,"ROLE_STAFF",Set.of(branch));
  String foreign=token(otherTenant,"ROLE_BUSINESS_OWNER",Set.of());
  String body=mvc.perform(post("/api/v1/catalog/items").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(itemBody("UNUSED","125.50","Unused"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
  String unused=id(body);
  mvc.perform(delete("/api/v1/catalog/items/"+unused+"/permanent").header("Authorization",staff)).andExpect(status().isForbidden());
  mvc.perform(delete("/api/v1/catalog/items/"+unused+"/permanent").header("Authorization",foreign)).andExpect(status().isNotFound());
  mvc.perform(delete("/api/v1/catalog/items/"+unused+"/permanent").header("Authorization",owner)).andExpect(status().isNoContent());
  mvc.perform(get("/api/v1/catalog/items/"+unused).header("Authorization",owner)).andExpect(status().isNotFound());
  body=mvc.perform(post("/api/v1/catalog/items").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content(itemBody("SOLD","125.50","Sold"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
  String sold=id(body);
  body=mvc.perform(post("/api/v1/orders").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content("{\"branchId\":\""+branch+"\"}")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
  String order=id(body);
  mvc.perform(post("/api/v1/orders/"+order+"/items").header("Authorization",owner).contentType(MediaType.APPLICATION_JSON).content("{\"catalogItemId\":\""+sold+"\",\"quantity\":1}")).andExpect(status().isOk());
  mvc.perform(delete("/api/v1/catalog/items/"+sold+"/permanent").header("Authorization",owner)).andExpect(status().isConflict())
    .andExpect(jsonPath("$.detail").value("Không thể xóa mặt hàng đã có trong đơn hàng. Bạn có thể ngừng kinh doanh mặt hàng này."));
  mvc.perform(get("/api/v1/orders/"+order).header("Authorization",owner)).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].itemName").value("Sold")).andExpect(jsonPath("$.items[0].unitPrice").value(125.50));
  assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM catalog_items WHERE id = ?",Integer.class,UUID.fromString(sold)));
 }
 @Test void legacyIndustryIsVisibleButNotSilentlyClassified() throws Exception {
  UUID tenant=UUID.randomUUID();
  jdbc.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,'ENTERTAINMENT','ACTIVE')",tenant,tenant.toString(),"Legacy test");
  String owner=token(tenant,"ROLE_BUSINESS_OWNER",Set.of());
  mvc.perform(get("/api/v1/tenants/"+tenant).header("Authorization",owner)).andExpect(status().isOk()).andExpect(jsonPath("$.industryType").value("ENTERTAINMENT"));
  mvc.perform(get("/api/v1/resources/allowed-type").header("Authorization",owner)).andExpect(status().isBadRequest());
  assertEquals("ENTERTAINMENT",jdbc.queryForObject("SELECT industry_type FROM tenants WHERE id = ?",String.class,tenant));
 }
 @Test void supportedIndustriesRoundTripWithoutReclassification() throws Exception {
  for (String industry : java.util.List.of("FNB_RESTAURANT", "ENTERTAINMENT_BILLIARDS", "ENTERTAINMENT_KARAOKE")) {
   UUID tenant=UUID.randomUUID();
   jdbc.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,?,'ACTIVE')",tenant,tenant.toString(),"Industry test",industry);
   String owner=token(tenant,"ROLE_BUSINESS_OWNER",Set.of());
   mvc.perform(get("/api/v1/tenants/"+tenant).header("Authorization",owner)).andExpect(status().isOk()).andExpect(jsonPath("$.industryType").value(industry));
  }
 }
 private static final String AUTH = "Authorization";
 private static final String ROLE_OWNER = "ROLE_BUSINESS_OWNER";
 private static final String TENANTS_API = "/api/v1/tenants";
 private static final String BRANCHES_API = "/api/v1/branches";
 private static final String CATALOG_API = "/api/v1/catalog/items";

 @Test void tenantAndBranchEnforceScopeAndValidationOnPostgres() throws Exception {
  UUID systemTenant = jdbc.queryForObject("SELECT id FROM tenants WHERE is_system", UUID.class);
  User adminUser = User.builder().tenantId(systemTenant).username("integration").fullName("Integration").status("ACTIVE").roles(Set.of("ROLE_SYSTEM_ADMIN")).branchIds(Set.of()).build();
  adminUser.setId(UUID.randomUUID());
  com.multiindustry.platform.common.SecurityTestFixtures.persistedUser(jdbc, adminUser);
  String admin = "Bearer " + tokens.generateToken(adminUser);
  UUID a;
  UUID b;
  String body;
  try {
   String suffix = UUID.randomUUID().toString().substring(0, 8);
   body = mvc.perform(post(TENANTS_API).header(AUTH, admin).contentType(MediaType.APPLICATION_JSON).content(tenantBody("A" + suffix))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
   a = UUID.fromString(id(body));
   body = mvc.perform(post(TENANTS_API).header(AUTH, admin).contentType(MediaType.APPLICATION_JSON).content(tenantBody("B" + suffix))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
   b = UUID.fromString(id(body));
   mvc.perform(post(TENANTS_API).header(AUTH, admin).contentType(MediaType.APPLICATION_JSON).content(tenantBody("A" + suffix))).andExpect(status().isConflict());
  } finally {
   jdbc.update("DELETE FROM users WHERE id = ?", adminUser.getId());
  }
  String ownerA = token(a, ROLE_OWNER, Set.of());
  String ownerB = token(b, ROLE_OWNER, Set.of());
  body = mvc.perform(post(BRANCHES_API).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content(branchBody("HQ"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
  String branch = id(body);
  mvc.perform(get("/api/v1/auth/me").header(AUTH, ownerA)).andExpect(status().isOk()).andExpect(jsonPath("$.branchIds[0]").value(branch));
  assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM user_branches WHERE branch_id = ?", Integer.class, UUID.fromString(branch)));
  mvc.perform(put(BRANCHES_API + "/" + branch).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"HQ\",\"name\":\"Updated Branch\",\"isActive\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Updated Branch"));
  mvc.perform(get(BRANCHES_API).header(AUTH, ownerA)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
  mvc.perform(post(BRANCHES_API).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content(branchBody("HQ"))).andExpect(status().isConflict());
  mvc.perform(get(BRANCHES_API + "/" + branch).header(AUTH, ownerB)).andExpect(status().isNotFound());
  mvc.perform(put(BRANCHES_API + "/" + branch).header(AUTH, ownerB).contentType(MediaType.APPLICATION_JSON).content(branchBody("FOREIGN"))).andExpect(status().isNotFound());
  mvc.perform(post(BRANCHES_API).header(AUTH, token(a, "ROLE_STAFF", Set.of())).contentType(MediaType.APPLICATION_JSON).content(branchBody("S"))).andExpect(status().isForbidden());
  mvc.perform(post(BRANCHES_API).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content(branchBody(""))).andExpect(status().isBadRequest());
 }

 private UUID insertBusinessTenant(String name) {
  UUID tenantId = UUID.randomUUID();
  jdbc.update("INSERT INTO tenants(id,code,name,industry_type,status) VALUES (?,?,?,'FNB_RESTAURANT','ACTIVE')", tenantId, tenantId.toString(), name);
  return tenantId;
 }

 @Test void catalogEnforcesScopeAndValidationOnPostgres() throws Exception {
  UUID a = insertBusinessTenant("Catalog A");
  UUID b = insertBusinessTenant("Catalog B");
  String ownerA = token(a, ROLE_OWNER, Set.of());
  String ownerB = token(b, ROLE_OWNER, Set.of());
  String body = mvc.perform(post(CATALOG_API).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content(itemBody("TEA", "100.00", "Tea"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
  String item = id(body);
  mvc.perform(post(CATALOG_API).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content(itemBody("TEA", "1", "Tea"))).andExpect(status().isConflict());
  mvc.perform(post(CATALOG_API).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content(itemBody("BAD", "-1", "Tea"))).andExpect(status().isBadRequest());
  mvc.perform(post(CATALOG_API).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content(itemBody("BAD", "0.001", "Tea"))).andExpect(status().isBadRequest());
  mvc.perform(post(CATALOG_API).header(AUTH, ownerB).contentType(MediaType.APPLICATION_JSON).content(itemBody("TEA", "100", "Other tenant"))).andExpect(status().isCreated());
  mvc.perform(get(CATALOG_API + "/" + item).header(AUTH, ownerB)).andExpect(status().isNotFound());
  mvc.perform(put(CATALOG_API + "/" + item).header(AUTH, ownerB).contentType(MediaType.APPLICATION_JSON).content(itemBody("TEA", "99", "Other"))).andExpect(status().isNotFound());
  mvc.perform(delete(CATALOG_API + "/" + item).header(AUTH, ownerB)).andExpect(status().isNotFound());
  mvc.perform(put(CATALOG_API + "/" + item).header(AUTH, ownerA).contentType(MediaType.APPLICATION_JSON).content(itemBody("TEA", "125.50", "Tea Updated"))).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Tea Updated"));
  mvc.perform(get(CATALOG_API).header(AUTH, ownerA)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
  mvc.perform(get(CATALOG_API + "/" + item).header(AUTH, ownerA)).andExpect(status().isOk()).andExpect(jsonPath("$.basePrice").value(125.50));
  mvc.perform(delete(CATALOG_API + "/" + item).header(AUTH, ownerA)).andExpect(status().isNoContent());
  mvc.perform(get(CATALOG_API + "/" + item).header(AUTH, ownerA)).andExpect(status().isOk()).andExpect(jsonPath("$.isActive").value(false));
 }
}
