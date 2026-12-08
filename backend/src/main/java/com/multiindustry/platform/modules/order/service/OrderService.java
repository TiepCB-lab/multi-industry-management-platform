package com.multiindustry.platform.modules.order.service;

import com.multiindustry.platform.modules.catalog.service.CatalogService;
import com.multiindustry.platform.modules.catalog.domain.CatalogItem;
import com.multiindustry.platform.common.exception.IllegalStateTransitionException;
import com.multiindustry.platform.common.exception.ResourceNotFoundException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.util.BusinessTimeWindow;
import com.multiindustry.platform.modules.configuration.repository.TenantConfigurationRepository;
import com.multiindustry.platform.modules.configuration.validator.ConfigurationValidator;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderItem;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.repository.OrderRepository;
import com.multiindustry.platform.modules.resource.domain.OperationalResource;
import com.multiindustry.platform.modules.resource.domain.ResourceType;
import com.multiindustry.platform.modules.resource.domain.ResourceStatus;
import com.multiindustry.platform.modules.resource.repository.OperationalResourceRepository;
import com.multiindustry.platform.modules.resource.service.IndustryResourcePolicy;
import com.multiindustry.platform.modules.tenant.repository.BranchRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.EnumSet;
import java.util.Locale;
import java.util.UUID;
import java.util.List;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.hibernate.Hibernate;

/**
 * Service quản lý đơn hàng, thêm món kèm snapshot giá và tính toán tổng tiền
 * authoritative.
 */
@Service
@Transactional
public class OrderService {

    private static final String EVENT_MODIFY_ITEMS = "MODIFY_ITEMS";
    private static final String EVENT_CHECKOUT_REQUEST = "CHECKOUT_REQUEST";
    private static final String EVENT_ASSIGN_ORDER = "ASSIGN_ORDER";
    private static final String EVENT_RELEASE_RESOURCE = "RELEASE_RESOURCE";
    private static final String EVENT_CANCEL_ORDER = "CANCEL_ORDER";

    private final OrderRepository orderRepository;
    private final CatalogService catalogService;
    private final OperationalResourceRepository resources;
    private final BranchRepository branches;
    private final TenantConfigurationRepository configurations;
    private final ConfigurationValidator validator;
    private final IndustryResourcePolicy industryPolicy;
    private final com.multiindustry.platform.modules.tenant.service.TenantService tenants;

    public OrderService(OrderRepository orderRepository, CatalogService catalogService,
            OperationalResourceRepository resources, BranchRepository branches, TenantConfigurationRepository configurations,
            ConfigurationValidator validator, IndustryResourcePolicy industryPolicy,
            com.multiindustry.platform.modules.tenant.service.TenantService tenants) {
        this.orderRepository = orderRepository;
        this.catalogService = catalogService;
        this.resources = resources;
        this.branches = branches;
        this.configurations = configurations;
        this.validator = validator;
        this.industryPolicy = industryPolicy;
        this.tenants = tenants;
    }

    public Order createOrder(UUID tenantId, UUID branchId, UUID resourceId, UUID sessionId, String snapshot) {
        tenants.lockActive(tenantId);
        String orderNumber = "ORD-" + UUID.randomUUID();
        Order order = new Order(tenantId, branchId, orderNumber);
        order.setResourceId(resourceId);
        order.setSessionId(sessionId);
        order.setConfigurationSnapshot(snapshot);
        order.setStatus(OrderStatus.OPEN);
        order.setSubtotal(BigDecimal.ZERO);
        order.setTimeCharge(BigDecimal.ZERO);
        order.setTaxAmount(BigDecimal.ZERO);
        order.setDiscountAmount(BigDecimal.ZERO);
        order.setTotalAmount(BigDecimal.ZERO);
        return orderRepository.save(order);
    }

    public Order updateTimeCharge(UUID orderId, BigDecimal timeCharge, UUID tenantId) {
        Order order = orderRepository.findByIdAndTenantIdForUpdate(orderId, tenantId)
                .orElseThrow(() -> new com.multiindustry.platform.common.exception.ResourceNotFoundException(
                        "Đơn hàng không tồn tại: " + orderId));
        if (order.getStatus() != OrderStatus.OPEN) {
            throw new IllegalStateTransitionException("Chỉ chốt cước cho đơn đang mở");
        }
        requireTransition(order.getConfigurationSnapshot(), EVENT_CHECKOUT_REQUEST);
        BigDecimal existingCharge = order.getTimeCharge() != null ? order.getTimeCharge() : BigDecimal.ZERO;
        BigDecimal addedCharge = timeCharge != null ? timeCharge : BigDecimal.ZERO;
        order.setTimeCharge(existingCharge.add(addedCharge));
        BigDecimal subtotal = order.getSubtotal() != null ? order.getSubtotal() : BigDecimal.ZERO;
        BigDecimal tax = order.getTaxAmount() != null ? order.getTaxAmount() : BigDecimal.ZERO;
        BigDecimal discount = order.getDiscountAmount() != null ? order.getDiscountAmount() : BigDecimal.ZERO;
        order.setTotalAmount(subtotal.add(order.getTimeCharge()).add(tax).subtract(discount));
        order.setStatus(OrderStatus.PENDING_PAYMENT);
        order.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return orderRepository.save(order);
    }

    public Order transferOrderToResource(UUID orderId, UUID targetResourceId, UUID newSessionId,
                                         BigDecimal addedTimeCharge, UUID tenantId) {
        Order order = orderRepository.findByIdAndTenantIdForUpdate(orderId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Đơn hàng không tồn tại: " + orderId));
        if (order.getStatus() != OrderStatus.OPEN) {
            throw new IllegalStateTransitionException("Chỉ chuyển bàn/phòng cho đơn đang mở");
        }
        BigDecimal existingCharge = order.getTimeCharge() != null ? order.getTimeCharge() : BigDecimal.ZERO;
        BigDecimal segmentCharge = addedTimeCharge != null ? addedTimeCharge : BigDecimal.ZERO;
        order.setTimeCharge(existingCharge.add(segmentCharge));
        order.setResourceId(targetResourceId);
        order.setSessionId(newSessionId);
        BigDecimal subtotal = order.getSubtotal() != null ? order.getSubtotal() : BigDecimal.ZERO;
        BigDecimal tax = order.getTaxAmount() != null ? order.getTaxAmount() : BigDecimal.ZERO;
        BigDecimal discount = order.getDiscountAmount() != null ? order.getDiscountAmount() : BigDecimal.ZERO;
        order.setTotalAmount(subtotal.add(order.getTimeCharge()).add(tax).subtract(discount));
        order.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return orderRepository.save(order);
    }

    public Order transferTable(TenantContext context, UUID orderId, UUID targetResourceId) {
        tenants.lockActive(context.tenantId());
        if (targetResourceId == null) {
            throw new IllegalStateTransitionException("Vui lòng chọn bàn đích");
        }
        Order order = orderRepository.findByIdAndTenantIdForUpdate(orderId, context.tenantId())
                .orElseThrow(OrderService::notFound);
        requireBranch(context, order.getBranchId());
        if (order.getStatus() != OrderStatus.OPEN) {
            throw new IllegalStateTransitionException("Chỉ đổi bàn cho đơn hàng đang phục vụ");
        }
        if (order.getSessionId() != null) {
            throw new IllegalStateTransitionException("Đơn gắn với phiên phải chuyển qua thao tác chuyển phiên");
        }
        UUID sourceResourceId = order.getResourceId();
        if (targetResourceId.equals(sourceResourceId)) {
            throw new IllegalStateTransitionException("Bàn đích phải khác bàn hiện tại");
        }
        requireTransition(order.getConfigurationSnapshot(), EVENT_ASSIGN_ORDER);
        if (sourceResourceId != null) {
            requireTransition(order.getConfigurationSnapshot(), EVENT_RELEASE_RESOURCE);
        }

        OperationalResource source = null;
        OperationalResource target;
        if (sourceResourceId == null) {
            target = resources.findByIdAndTenantIdForUpdate(targetResourceId, context.tenantId())
                    .orElseThrow(OrderService::notFound);
        } else if (sourceResourceId.compareTo(targetResourceId) < 0) {
            source = resources.findByIdAndTenantIdForUpdate(sourceResourceId, context.tenantId())
                    .orElseThrow(OrderService::notFound);
            target = resources.findByIdAndTenantIdForUpdate(targetResourceId, context.tenantId())
                    .orElseThrow(OrderService::notFound);
        } else {
            target = resources.findByIdAndTenantIdForUpdate(targetResourceId, context.tenantId())
                    .orElseThrow(OrderService::notFound);
            source = resources.findByIdAndTenantIdForUpdate(sourceResourceId, context.tenantId())
                    .orElseThrow(OrderService::notFound);
        }

        if (!order.getBranchId().equals(target.getBranchId())) {
            throw notFound();
        }
        industryPolicy.requireAllowed(context.tenantId(), target.getResourceType());
        if (target.getResourceType() != ResourceType.TABLE_FNB || !target.isAvailable()
                || orderRepository.existsByResourceIdAndStatusIn(targetResourceId,
                        List.of(OrderStatus.OPEN, OrderStatus.PENDING_PAYMENT))) {
            throw new IllegalStateTransitionException("Bàn đích không sẵn sàng phục vụ");
        }
        if (source != null) {
            if (!order.getBranchId().equals(source.getBranchId())
                    || source.getStatus() != ResourceStatus.OCCUPIED
                    || source.getCurrentSessionId() != null) {
                throw new IllegalStateTransitionException("Bàn hiện tại không còn thuộc đơn hàng này");
            }
            source.release();
            resources.save(source);
        }
        target.occupy(null);
        resources.save(target);
        order.setResourceId(targetResourceId);
        order.setUpdatedBy(context.username());
        order.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        Hibernate.initialize(order.getItems());
        return orderRepository.save(order);
    }

    public void cancelOrderForSession(UUID orderId, UUID tenantId) {
        orderRepository.findByIdAndTenantIdForUpdate(orderId, tenantId).ifPresent(order -> {
            if (order.getStatus() == OrderStatus.OPEN || order.getStatus() == OrderStatus.PENDING_PAYMENT) {
                requireTransition(order.getConfigurationSnapshot(), EVENT_CANCEL_ORDER);
                order.setStatus(OrderStatus.CANCELLED);
                order.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
                orderRepository.save(order);
            }
        });
    }

    public Order createSale(TenantContext context, UUID branchId, UUID resourceId) {
        tenants.lockActive(context.tenantId());
        requireBranch(context, branchId);
        String snapshot = configurations.findByTenantIdAndStatus(context.tenantId(), "ACTIVE")
                .map(config -> config.getSchemaData()).orElse(null);
        if (branches.findByIdAndTenantId(branchId, context.tenantId()).isEmpty())
            throw notFound();
        if (resourceId != null) {
            OperationalResource resource = resources.findByIdAndTenantIdForUpdate(resourceId, context.tenantId())
                    .orElseThrow(OrderService::notFound);
            if (!branchId.equals(resource.getBranchId()))
                throw notFound();
            industryPolicy.requireAllowed(context.tenantId(), resource.getResourceType());
            if (resource.getResourceType() != ResourceType.TABLE_FNB || !resource.isAvailable()
                    || orderRepository.existsByResourceIdAndStatusIn(resourceId,
                            List.of(OrderStatus.OPEN, OrderStatus.PENDING_PAYMENT))) {
                throw new IllegalStateTransitionException("Bàn không sẵn sàng tạo đơn");
            }
            requireTransition(snapshot, EVENT_ASSIGN_ORDER);
            resource.occupy(null);
            resources.save(resource);
        }
        return createOrder(context.tenantId(), branchId, resourceId, null, snapshot);
    }

    @Transactional(readOnly = true)
    public List<Order> list(TenantContext context, UUID branchId, OrderStatus status) {
        return queryOrders(context, branchId, new OrderListFilter(status, null, null, null, null, null));
    }

    @Transactional(readOnly = true)
    public List<Order> list(TenantContext context, UUID branchId, OrderListFilter filter) {
        OrderListFilter effectiveFilter = filter != null ? filter : new OrderListFilter(null, null, null, null, null, null);
        return queryOrders(context, branchId, effectiveFilter);
    }

    private List<Order> queryOrders(TenantContext context, UUID branchId, OrderListFilter filter) {
        requireBranch(context, branchId);
        if (branches.findByIdAndTenantId(branchId, context.tenantId()).isEmpty()) throw notFound();
        BusinessTimeWindow.validateRange(filter.from(), filter.to());
        String normalizedQuery = filter.query() == null ? "" : filter.query().trim().toLowerCase(Locale.ROOT);
        List<Order> result = hasOrderFilter(filter, normalizedQuery)
                ? findFilteredOrders(context.tenantId(), branchId, filter, normalizedQuery)
                : findUnfilteredOrders(context.tenantId(), branchId, filter.status());
        result.forEach(order -> Hibernate.initialize(order.getItems()));
        return result;
    }

    private List<Order> findUnfilteredOrders(UUID tenantId, UUID branchId, OrderStatus status) {
        return status == null
                ? orderRepository.findAllByTenantIdAndBranchIdOrderByCreatedAtDesc(tenantId, branchId)
                : orderRepository.findAllByTenantIdAndBranchIdAndStatusOrderByCreatedAtDesc(tenantId, branchId, status);
    }

    private List<Order> findFilteredOrders(UUID tenantId, UUID branchId, OrderListFilter filter, String normalizedQuery) {
        EnumSet<OrderStatus> effectiveStatuses = resolveOrderStatuses(filter.status(), filter.statuses());
        String pattern = normalizedQuery.isEmpty() ? "" : "%" + normalizedQuery + "%";
        return orderRepository.findFiltered(
                tenantId,
                branchId,
                effectiveStatuses,
                BusinessTimeWindow.rangeStart(filter.from()),
                BusinessTimeWindow.rangeEnd(filter.to()),
                pattern,
                BusinessTimeWindow.limitPageable(filter.limit()));
    }

    private static boolean hasOrderFilter(OrderListFilter filter, String normalizedQuery) {
        boolean hasStatuses = filter.statuses() != null && !filter.statuses().isEmpty();
        return hasStatuses || filter.from() != null || filter.to() != null || !normalizedQuery.isEmpty() || filter.limit() != null;
    }

    private static EnumSet<OrderStatus> resolveOrderStatuses(OrderStatus status, Collection<OrderStatus> statuses) {
        EnumSet<OrderStatus> resolved = EnumSet.noneOf(OrderStatus.class);
        if (statuses != null) resolved.addAll(statuses);
        if (status != null) resolved.add(status);
        return resolved.isEmpty() ? EnumSet.allOf(OrderStatus.class) : resolved;
    }

    public record OrderListFilter(
            OrderStatus status,
            Collection<OrderStatus> statuses,
            LocalDate from,
            LocalDate to,
            String query,
            Integer limit) { }

    @Transactional(readOnly = true)
    public Order get(TenantContext context, UUID orderId) {
        Order order = orderRepository.findByIdAndTenantId(orderId, context.tenantId())
                .orElseThrow(OrderService::notFound);
        requireBranch(context, order.getBranchId());
        Hibernate.initialize(order.getItems());
        return order;
    }

    public Order addItem(TenantContext context, UUID orderId, UUID catalogItemId, int quantity) {
        requireQuantity(quantity);
        Order order = lockedOpen(context, orderId);
        requireTransition(order.getConfigurationSnapshot(), EVENT_MODIFY_ITEMS);
        CatalogItem product = catalogService.get(context.tenantId(), catalogItemId);
        if (!Boolean.TRUE.equals(product.getIsActive()))
            throw new IllegalStateTransitionException("Mặt hàng đã ngừng bán");
        OrderItem item = new OrderItem();
        item.setOrder(order);
        item.setCatalogItemId(product.getId());
        item.setItemCodeSnapshot(product.getCode());
        item.setItemNameSnapshot(product.getName());
        item.setUnitPriceSnapshot(product.getBasePrice());
        item.setQuantity(quantity);
        item.setTotalPrice(product.getBasePrice().multiply(BigDecimal.valueOf(quantity)));
        order.getItems().add(item);
        return saveTotal(order);
    }

    public Order checkout(TenantContext context, UUID orderId) {
        Order order = lockedOpen(context, orderId);
        if (order.getSessionId() != null) {
            throw new IllegalStateTransitionException("Phải kết thúc phiên trước khi thanh toán");
        }
        if (order.getItems().isEmpty() && order.getTimeCharge().signum() <= 0) {
            throw new IllegalStateTransitionException("Không thể thanh toán đơn trống");
        }
        requireTransition(order.getConfigurationSnapshot(), EVENT_CHECKOUT_REQUEST);
        order.setStatus(OrderStatus.PENDING_PAYMENT);
        order.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return orderRepository.save(order);
    }

    public Order cancelSale(TenantContext context, UUID orderId, String reason) {
        Order order = orderRepository.findByIdAndTenantIdForUpdate(orderId, context.tenantId())
                .orElseThrow(OrderService::notFound);
        requireBranch(context, order.getBranchId());
        if (order.getSessionId() != null) {
            throw new IllegalStateTransitionException("Đơn gắn với phiên phải được xử lý qua luồng phiên");
        }
        if (order.getStatus() != OrderStatus.OPEN && order.getStatus() != OrderStatus.PENDING_PAYMENT) {
            throw new IllegalStateTransitionException("Chỉ có thể hủy đơn đang mở hoặc chờ thanh toán");
        }
        requireTransition(order.getConfigurationSnapshot(), EVENT_CANCEL_ORDER);
        if (order.getResourceId() != null) {
            requireTransition(order.getConfigurationSnapshot(), EVENT_RELEASE_RESOURCE);
            OperationalResource resource = resources.findByIdAndTenantIdForUpdate(order.getResourceId(), context.tenantId())
                    .orElseThrow(OrderService::notFound);
            if (!order.getBranchId().equals(resource.getBranchId()) || resource.getStatus() != ResourceStatus.OCCUPIED
                    || resource.getCurrentSessionId() != null) {
                throw new IllegalStateTransitionException("Bàn không còn thuộc đơn hàng này");
            }
            resource.release();
            resources.save(resource);
        }
        order.setStatus(OrderStatus.CANCELLED);
        order.setCancelReason(reason.strip());
        order.setUpdatedBy(context.username());
        order.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        Hibernate.initialize(order.getItems());
        return orderRepository.save(order);
    }

    public Order updateItem(TenantContext context, UUID orderId, UUID itemId, int quantity) {
        requireQuantity(quantity);
        Order order = lockedOpen(context, orderId);
        requireTransition(order.getConfigurationSnapshot(), EVENT_MODIFY_ITEMS);
        OrderItem item = findItem(order, itemId);
        item.setQuantity(quantity);
        item.setTotalPrice(item.getUnitPriceSnapshot().multiply(BigDecimal.valueOf(quantity)));
        return saveTotal(order);
    }

    public Order removeItem(TenantContext context, UUID orderId, UUID itemId) {
        Order order = lockedOpen(context, orderId);
        requireTransition(order.getConfigurationSnapshot(), EVENT_MODIFY_ITEMS);
        order.getItems().remove(findItem(order, itemId));
        return saveTotal(order);
    }

    private Order lockedOpen(TenantContext context, UUID orderId) {
        Order order = orderRepository.findByIdAndTenantIdForUpdate(orderId, context.tenantId())
                .orElseThrow(OrderService::notFound);
        requireBranch(context, order.getBranchId());
        if (order.getStatus() != OrderStatus.OPEN)
            throw new IllegalStateTransitionException("Chỉ được sửa món trong đơn đang mở");
        return order;
    }

    private Order saveTotal(Order order) {
        BigDecimal subtotal = order.getItems().stream().map(OrderItem::getTotalPrice).reduce(BigDecimal.ZERO,
                BigDecimal::add);
        order.setSubtotal(subtotal);
        order.setTotalAmount(
                subtotal.add(order.getTimeCharge()).add(order.getTaxAmount()).subtract(order.getDiscountAmount()));
        order.setUpdatedAt(OffsetDateTime.now(ZoneOffset.UTC));
        return orderRepository.save(order);
    }

    private static OrderItem findItem(Order order, UUID itemId) {
        return order.getItems().stream().filter(item -> itemId.equals(item.getId())).findFirst()
                .orElseThrow(OrderService::notFound);
    }

    private static void requireQuantity(int quantity) {
        if (quantity <= 0)
            throw new IllegalStateTransitionException("Số lượng phải lớn hơn 0");
    }

    private void requireTransition(String snapshot, String event) {
        if (!validator.permits(snapshot, event)) throw new IllegalStateTransitionException("Quy tắc đơn hàng không cho phép thao tác");
    }

    private static void requireBranch(TenantContext context, UUID branchId) {
        if (context == null || context.tenantId() == null || !context.isBranchAccessible(branchId))
            throw notFound();
    }

    private static ResourceNotFoundException notFound() {
        return new ResourceNotFoundException("Không tìm thấy đơn hàng, chi nhánh hoặc bàn");
    }
}
