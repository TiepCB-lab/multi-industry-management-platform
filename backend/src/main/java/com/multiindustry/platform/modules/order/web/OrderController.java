package com.multiindustry.platform.modules.order.web;

import com.multiindustry.platform.common.exception.TenantAccessDeniedException;
import com.multiindustry.platform.common.exception.BusinessRuleException;
import com.multiindustry.platform.common.security.TenantContext;
import com.multiindustry.platform.common.security.TenantContextHolder;
import com.multiindustry.platform.modules.order.domain.Order;
import com.multiindustry.platform.modules.order.domain.OrderItem;
import com.multiindustry.platform.modules.order.domain.OrderStatus;
import com.multiindustry.platform.modules.order.service.OrderService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/orders")
@PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER','CASHIER','STAFF')")
public class OrderController {
    private final OrderService orders;

    public OrderController(OrderService orders) { this.orders = orders; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse create(@Valid @RequestBody CreateOrder request) {
        TenantContext context = context();
        UUID branch = request.branchId() != null ? request.branchId() : context.currentBranchId();
        return response(orders.createSale(context, branch, request.resourceId()));
    }

    @GetMapping("/{id}")
    public OrderResponse get(@PathVariable UUID id) { return response(orders.get(context(), id)); }

    @GetMapping
    public List<OrderResponse> list(
            @RequestParam(required = false) UUID branchId,
            @RequestParam(required = false) OrderStatus status,
            @RequestParam(required = false) List<OrderStatus> statuses,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Integer limit) {
        if (branchId == null) throw new BusinessRuleException("Vui lòng chọn chi nhánh");
        var filter = new OrderService.OrderListFilter(status, statuses, from, to, q, limit);
        return orders.list(context(), branchId, filter).stream().map(OrderController::response).toList();
    }

    @PostMapping("/{id}/checkout")
    public OrderResponse checkout(@PathVariable UUID id) { return response(orders.checkout(context(), id)); }

    @PostMapping("/{id}/transfer-resource")
    public OrderResponse transferResource(@PathVariable UUID id, @Valid @RequestBody TransferResource request) {
        return response(orders.transferTable(context(), id, request.targetResourceId()));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('BUSINESS_OWNER','BRANCH_MANAGER')")
    public OrderResponse cancel(@PathVariable UUID id, @Valid @RequestBody CancelOrder request) {
        return response(orders.cancelSale(context(), id, request.reason()));
    }

    @PostMapping("/{id}/items")
    public OrderResponse add(@PathVariable UUID id, @Valid @RequestBody AddItem request) {
        return response(orders.addItem(context(), id, request.catalogItemId(), request.quantity()));
    }

    @PutMapping("/{id}/items/{itemId}")
    public OrderResponse update(@PathVariable UUID id, @PathVariable UUID itemId, @Valid @RequestBody Quantity request) {
        return response(orders.updateItem(context(), id, itemId, request.quantity()));
    }

    @DeleteMapping("/{id}/items/{itemId}")
    public OrderResponse remove(@PathVariable UUID id, @PathVariable UUID itemId) {
        return response(orders.removeItem(context(), id, itemId));
    }

    private static TenantContext context() {
        return TenantContextHolder.getContext().filter(value -> value.tenantId() != null)
                .orElseThrow(() -> new TenantAccessDeniedException("Không xác định tenant"));
    }

    private static OrderResponse response(Order o) {
        BigDecimal beforeRounding = o.getSubtotal().add(o.getTimeCharge()).add(o.getTaxAmount()).subtract(o.getDiscountAmount());
        return new OrderResponse(o.getId(), o.getOrderNumber(), o.getTenantId(), o.getBranchId(), o.getResourceId(),
                o.getSessionId(), o.getStatus(), o.getItems().stream().map(ItemResponse::from).toList(), o.getSubtotal(),
                o.getTimeCharge(), o.getTaxAmount(), o.getDiscountAmount(), o.getTotalAmount(), o.payableAmount(),
                o.payableAmount().subtract(beforeRounding), o.getCreatedAt(), o.getUpdatedAt());
    }

    public record CreateOrder(UUID branchId, UUID resourceId) { }
    public record TransferResource(@NotNull UUID targetResourceId) { }
    public record CancelOrder(@NotBlank @Size(max = 500) String reason) { }
    public record AddItem(@NotNull UUID catalogItemId, @Positive int quantity) { }
    public record Quantity(@Positive int quantity) { }
    public record ItemResponse(UUID id, UUID catalogItemId, String itemName, BigDecimal unitPrice, int quantity, BigDecimal totalPrice) {
        static ItemResponse from(OrderItem item) {
            return new ItemResponse(item.getId(), item.getCatalogItemId(), item.getItemNameSnapshot(),
                    item.getUnitPriceSnapshot(), item.getQuantity(), item.getTotalPrice());
        }
    }
    public record OrderResponse(UUID id, String orderNumber, UUID tenantId, UUID branchId, UUID resourceId, UUID sessionId,
            OrderStatus status, List<ItemResponse> items, BigDecimal subtotal, BigDecimal timeCharge, BigDecimal taxAmount,
            BigDecimal discountAmount, BigDecimal totalAmount, BigDecimal payableAmount, BigDecimal roundingAdjustment,
            OffsetDateTime createdAt, OffsetDateTime updatedAt) { }
}
