package com.multiindustry.platform.modules.management;
import com.multiindustry.platform.common.exception.*;
import com.multiindustry.platform.modules.catalog.domain.*;
import com.multiindustry.platform.modules.catalog.dto.CatalogItemRequest;
import com.multiindustry.platform.modules.catalog.repository.CatalogItemRepository;
import com.multiindustry.platform.modules.catalog.service.CatalogService;
import com.multiindustry.platform.modules.tenant.domain.*;
import com.multiindustry.platform.modules.tenant.dto.*;
import com.multiindustry.platform.modules.tenant.repository.*;
import com.multiindustry.platform.modules.tenant.service.*;
import com.multiindustry.platform.modules.identity.domain.User;
import com.multiindustry.platform.modules.identity.repository.UserRepository;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ManagementServiceTest {
 final UUID tenant=UUID.randomUUID();
 @Test void tenantRejectsDuplicateCode() {
  TenantRepository repo=mock(TenantRepository.class); when(repo.existsByCode("A")).thenReturn(true);
  TenantService service=new TenantService(repo, mock(org.springframework.jdbc.core.JdbcTemplate.class));
  TenantRequest request=new TenantRequest(" A ","Business",IndustryType.FNB_RESTAURANT);
  assertThrows(DuplicateCodeException.class,()->service.create(request));
  verify(repo,never()).saveAndFlush(any());
 }
 @Test void tenantCannotBeCreatedWithAmbiguousLegacyIndustry() {
  TenantRepository repo=mock(TenantRepository.class);
  TenantService service=new TenantService(repo, mock(org.springframework.jdbc.core.JdbcTemplate.class));
  TenantRequest request=new TenantRequest("LEGACY","Business",IndustryType.ENTERTAINMENT);
  assertThrows(BusinessRuleException.class,()->service.create(request));
  verify(repo,never()).saveAndFlush(any());
 }
 @Test void branchRejectsDuplicateAndCrossTenantUpdate() {
  BranchRepository repo=mock(BranchRepository.class); UserRepository users=mock(UserRepository.class); UUID owner=UUID.randomUUID(); when(users.findByIdAndTenantId(owner,tenant)).thenReturn(Optional.of(User.builder().build())); BranchService service=new BranchService(repo,users);
  Branch duplicate=Branch.builder().tenantId(tenant).code("A").name("A").isActive(true).build(); duplicate.setId(UUID.randomUUID());
  when(repo.findByTenantIdAndCode(tenant,"A")).thenReturn(Optional.of(duplicate));
  var request=new BranchRequest("A","Name",null,null,true);
  assertThrows(DuplicateCodeException.class,()->service.create(tenant,owner,request));
  UUID other=UUID.randomUUID(); when(repo.findByIdAndTenantId(other,tenant)).thenReturn(Optional.empty());
  assertThrows(ResourceNotFoundException.class,()->service.update(tenant,other,request));
  verify(repo,never()).saveAndFlush(any());
 }
 @Test void branchCreationUsesAuthenticatedTenant() {
  BranchRepository repo=mock(BranchRepository.class); UserRepository users=mock(UserRepository.class); UUID owner=UUID.randomUUID(); User user=User.builder().build(); when(users.findByIdAndTenantId(owner,tenant)).thenReturn(Optional.of(user)); BranchService service=new BranchService(repo,users);
  UUID branchId=UUID.randomUUID(); when(repo.saveAndFlush(any())).thenAnswer(call -> { Branch saved=call.getArgument(0); saved.setId(branchId); return saved; });
  Branch branch=service.create(tenant,owner,new BranchRequest(" HQ "," Headquarters ",null,null,true));
  assertTrue(user.getBranchIds().contains(branchId));
  assertEquals(tenant,branch.getTenantId()); assertEquals("HQ",branch.getCode()); assertEquals("Headquarters",branch.getName());
 }
 @Test void catalogCreatesScopedItemAndRejectsDuplicatesAndCrossTenant() {
  CatalogItemRepository repo=mock(CatalogItemRepository.class); CatalogService service=new CatalogService(repo);
  when(repo.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
  var request=new CatalogItemRequest(" A "," Tea "," Drinks "," cup ",new BigDecimal("100.50"),ItemType.PRODUCT,true);
  CatalogItem item=service.create(tenant,request);
  assertEquals(tenant,item.getTenantId()); assertEquals("A",item.getCode()); assertEquals(new BigDecimal("100.50"),item.getBasePrice());
  CatalogItem duplicate=new CatalogItem();duplicate.setId(UUID.randomUUID()); when(repo.findByTenantIdAndCode(tenant,"A")).thenReturn(Optional.of(duplicate));
  assertThrows(DuplicateCodeException.class,()->service.create(tenant,request));
  UUID other=UUID.randomUUID(); when(repo.findByIdAndTenantId(other,tenant)).thenReturn(Optional.empty());
  assertThrows(ResourceNotFoundException.class,()->service.get(tenant,other));
 }
 @Test void catalogDeleteIsScopedAndSoft() {
  CatalogItemRepository repo=mock(CatalogItemRepository.class); CatalogService service=new CatalogService(repo);
  UUID id=UUID.randomUUID(); CatalogItem item=new CatalogItem();item.setIsActive(true);
  when(repo.findByIdAndTenantId(id,tenant)).thenReturn(Optional.of(item));
  service.deactivate(tenant,id); assertFalse(item.getIsActive()); verify(repo).save(item); verify(repo,never()).delete(any());
 }
}
