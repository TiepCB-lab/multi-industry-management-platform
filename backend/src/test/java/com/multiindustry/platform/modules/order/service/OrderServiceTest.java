package com.multiindustry.platform.modules.order.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.modules.catalog.domain.CatalogItem;
import com.multiindustry.platform.modules.catalog.service.CatalogService;
import com.multiindustry.platform.modules.configuration.repository.TenantConfigurationRepository;
import com.multiindustry.platform.modules.configuration.validator.ConfigurationValidator;
import com.multiindustry.platform.modules.order.domain.*;
import com.multiindustry.platform.modules.order.repository.*;
import com.multiindustry.platform.modules.resource.domain.*;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.resource.service.IndustryResourcePolicy;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrderServiceTest {
    private final OrderRepository orders = mock(OrderRepository.class);
    private final CatalogService catalog = mock(CatalogService.class);
    private final OperationalResourceRepository resources = mock(OperationalResourceRepository.class);
    private final BranchRepository branches = mock(BranchRepository.class);
    private final OrderService service = new OrderService(orders, catalog, resources, branches,
            mock(TenantConfigurationRepository.class), new ConfigurationValidator(), mock(IndustryResourcePolicy.class), mock(com.multiindustry.platform.modules.tenant.service.TenantService.class));
    private final UUID tenant = UUID.randomUUID(), branch = UUID.randomUUID(), orderId = UUID.randomUUID();
    private final TenantContext context = new TenantContext(tenant, List.of(branch), branch, UUID.randomUUID(), "staff", List.of());
    private Order order;

    @BeforeEach
    void setup() {
        order = new Order(tenant, branch, "ORDER");
        order.setId(orderId);
        when(orders.findByIdAndTenantIdForUpdate(orderId, tenant)).thenReturn(Optional.of(order));
        when(orders.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void snapshotsPriceAndRecalculatesFromServerValues() {
        UUID productId = UUID.randomUUID();
        CatalogItem product = new CatalogItem();
        product.setId(productId); product.setCode("COFFEE"); product.setName("Cà phê");
        product.setBasePrice(new BigDecimal("25000.00")); product.setIsActive(true);
        when(catalog.get(tenant, productId)).thenReturn(product);

        service.addItem(context, orderId, productId, 2);
        OrderItem item = order.getItems().getFirst();
        UUID itemId = UUID.randomUUID(); item.setId(itemId);
        product.setBasePrice(new BigDecimal("30000.00")); product.setName("Đổi tên");
        service.updateItem(context, orderId, itemId, 3);
        assertEquals("Cà phê", item.getItemNameSnapshot());
        assertEquals(new BigDecimal("25000.00"), item.getUnitPriceSnapshot());
        assertEquals(new BigDecimal("75000.00"), order.getSubtotal());
        assertEquals(new BigDecimal("75000.00"), order.getTotalAmount());

        service.addItem(context, orderId, productId, 1);
        assertEquals(new BigDecimal("105000.00"), order.getTotalAmount());
        service.removeItem(context, orderId, itemId);
        assertEquals(new BigDecimal("30000.00"), order.getTotalAmount());
    }

    @Test
    void rejectsClosedOrderWrongBranchAndInvalidQuantity() {
        UUID itemId = UUID.randomUUID();
        UUID productId = UUID.randomUUID();
        order.setStatus(OrderStatus.PENDING_PAYMENT);
        assertThrows(IllegalStateTransitionException.class, () -> service.removeItem(context, orderId, itemId));
        order.setStatus(OrderStatus.OPEN);
        order.setBranchId(UUID.randomUUID());
        assertThrows(ResourceNotFoundException.class, () -> service.addItem(context, orderId, productId, 1));
        assertThrows(IllegalStateTransitionException.class, () -> service.addItem(context, orderId, productId, 0));
    }

    @Test
    void rejectsUnavailableTableAndForeignBranch() {
        UUID resourceId = UUID.randomUUID();
        UUID foreignBranch = UUID.randomUUID();
        when(branches.findByIdAndTenantId(branch, tenant)).thenReturn(Optional.of(mock(com.multiindustry.platform.modules.tenant.domain.Branch.class)));
        OperationalResource resource = new OperationalResource(tenant, branch, "T1", "Bàn", ResourceType.TABLE_FNB);
        resource.occupy(null);
        when(resources.findByIdAndTenantIdForUpdate(resourceId, tenant)).thenReturn(Optional.of(resource));
        assertThrows(IllegalStateTransitionException.class, () -> service.createSale(context, branch, resourceId));
        assertThrows(ResourceNotFoundException.class, () -> service.createSale(context, foreignBranch, null));
    }

    @Test
    void createsTakeawayAndAvailableTableOrders() {
        UUID resourceId = UUID.randomUUID();
        when(branches.findByIdAndTenantId(branch, tenant)).thenReturn(Optional.of(mock(com.multiindustry.platform.modules.tenant.domain.Branch.class)));
        OperationalResource resource = new OperationalResource(tenant, branch, "T1", "Bàn", ResourceType.TABLE_FNB);
        when(resources.findByIdAndTenantIdForUpdate(resourceId, tenant)).thenReturn(Optional.of(resource));
        assertNull(service.createSale(context, branch, null).getResourceId());
        assertEquals(resourceId, service.createSale(context, branch, resourceId).getResourceId());
        assertEquals(ResourceStatus.OCCUPIED, resource.getStatus());
    }

    @Test
    void transferTableMovesFnbOrderKeepingItemsAndAccumulatesSessionTimeCharge() {
        UUID sourceId = UUID.randomUUID(), targetId = UUID.randomUUID();
        OperationalResource source = new OperationalResource(tenant, branch, "BAN-01", "Bàn 01", ResourceType.TABLE_FNB);
        source.setId(sourceId);
        source.occupy(null);
        OperationalResource target = new OperationalResource(tenant, branch, "BAN-02", "Bàn 02", ResourceType.TABLE_FNB);
        target.setId(targetId);

        order.setResourceId(sourceId);
        order.setSubtotal(new BigDecimal("55000.00"));
        order.setTotalAmount(new BigDecimal("55000.00"));

        when(resources.findByIdAndTenantIdForUpdate(sourceId, tenant)).thenReturn(Optional.of(source));
        when(resources.findByIdAndTenantIdForUpdate(targetId, tenant)).thenReturn(Optional.of(target));

        Order moved = service.transferTable(context, orderId, targetId);
        assertEquals(targetId, moved.getResourceId());
        assertEquals(ResourceStatus.AVAILABLE, source.getStatus());
        assertEquals(ResourceStatus.OCCUPIED, target.getStatus());

        UUID seg2Session = UUID.randomUUID();
        Order afterSeg1 = service.transferOrderToResource(orderId, targetId, seg2Session, new BigDecimal("45000.00"), tenant);
        assertEquals(OrderStatus.OPEN, afterSeg1.getStatus());
        assertEquals(seg2Session, afterSeg1.getSessionId());
        assertEquals(new BigDecimal("45000.00"), afterSeg1.getTimeCharge());
        assertEquals(new BigDecimal("100000.00"), afterSeg1.getTotalAmount());

        Order afterSeg2 = service.updateTimeCharge(orderId, new BigDecimal("60000.00"), tenant);
        assertEquals(OrderStatus.PENDING_PAYMENT, afterSeg2.getStatus());
        assertEquals(new BigDecimal("105000.00"), afterSeg2.getTimeCharge());
        assertEquals(new BigDecimal("160000.00"), afterSeg2.getTotalAmount());
    }
}
