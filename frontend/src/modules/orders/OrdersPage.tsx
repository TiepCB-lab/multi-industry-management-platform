import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Banknote, CakeSlice, Check, CheckCheck, ChevronLeft, ChevronRight, Clock3, Coffee, CreditCard, Croissant, CupSoda, Download, GlassWater, LayoutGrid, List, Minus, Plus, ReceiptText, Sandwich, ShoppingBag, Trash2, Utensils, Wallet, X, type LucideIcon } from 'lucide-react';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { duration, money, orderTotal, sessionCharge, shortTime, useWorkspace, type Order, type PaymentMethod } from '@/shared/store/workspace';
import * as ordersApi from './ordersApi';

const orderLabels = { OPEN: 'Đang phục vụ', PENDING_PAYMENT: 'Chờ thanh toán', COMPLETED: 'Đã thanh toán', CANCELLED: 'Đã hủy' };
const orderTones = { OPEN: 'blue', PENDING_PAYMENT: 'amber', COMPLETED: 'green', CANCELLED: 'red' } as const;
const paymentLabels = { CASH: 'Tiền mặt', CARD: 'Thẻ ngân hàng', TRANSFER: 'Chuyển khoản' };
const productIcons: Record<string, LucideIcon> = { Coffee, CupSoda, GlassWater, Utensils, Sandwich, CakeSlice, Croissant };

export function OrdersPage() {
  const { branch, resources, orders, products, sessions, actions } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState<'POS' | 'LIST'>('POS');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [orderQuery, setOrderQuery] = useState('');
  const [status, setStatus] = useState('ALL');
  const [orderPage, setOrderPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [customer, setCustomer] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [confirmCheckout, setConfirmCheckout] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [, setTick] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setTick(value => value + 1), 30_000); return () => window.clearInterval(timer); }, []);

  const selected = orders.find(order => order.id === searchParams.get('order')) ?? orders.find(order => order.status === 'OPEN' || order.status === 'PENDING_PAYMENT') ?? orders[0];
  const resource = resources.find(item => item.id === selected?.resourceId);
  const activeSession = sessions.find(session => session.orderId === selected?.id && session.status === 'ACTIVE');
  const editable = selected?.status === 'OPEN';
  const activeOrders = orders.filter(order => order.status === 'OPEN' || order.status === 'PENDING_PAYMENT');
  const categories = Array.from(new Set(products.filter(product => product.active).map(product => product.category)));
  const filteredProducts = products.filter(product => product.active && (category === 'ALL' || product.category === category) && product.name.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  const filteredOrders = orders.filter(order => (status === 'ALL' || order.status === status) && `${order.code} ${order.customer} ${resources.find(item => item.id === order.resourceId)?.name || 'Mang đi'}`.toLocaleLowerCase('vi').includes(orderQuery.toLocaleLowerCase('vi'))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pageCount = Math.max(1, Math.ceil(filteredOrders.length / 12));
  const currentPage = Math.min(orderPage, pageCount);
  const visibleOrders = filteredOrders.slice((currentPage - 1) * 12, currentPage * 12);
  const itemSubtotal = selected?.items.reduce((total, item) => total + item.price * item.quantity, 0) ?? 0;
  const timeCharge = activeSession ? sessionCharge(activeSession) : selected?.timeCharge ?? 0;
  const tax = Math.round((itemSubtotal + timeCharge) * (selected?.taxRate ?? 0) / 100);
  const total = itemSubtotal + timeCharge + tax;
  const itemCount = selected?.items.reduce((count, item) => count + item.quantity, 0) ?? 0;

  function chooseOrder(id: string) {
    setSearchParams({ order: id });
    setView('POS');
    setPaying(false);
    setConfirmCheckout(false);
    setCancelling(false);
  }

  function openPayment() {
    setPaymentMethod('CASH');
    setCashReceived(String(selected ? orderTotal(selected) : 0));
    setPaying(true);
  }

  function downloadReceipt(order: Order) {
    const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const receiptTax = Math.round((subtotal + order.timeCharge) * (order.taxRate ?? 0) / 100);
    const text = [branch.name, 'PHIẾU THANH TOÁN MẪU — KHÔNG PHẢI HÓA ĐƠN THUẾ', order.code, `Ngày: ${new Date(order.paidAt || order.createdAt).toLocaleString('vi-VN')}`, `Khách hàng: ${order.customer}`, `Bàn/phòng: ${resources.find(item => item.id === order.resourceId)?.name || 'Mang đi'}`, '--------------------------------------', ...order.items.map(item => `${item.name} x ${item.quantity}: ${money(item.price * item.quantity)}`), `Cước giờ: ${money(order.timeCharge)}`, `Thuế (${order.taxRate ?? 0}%): ${money(receiptTax)}`, `TỔNG CỘNG: ${money(orderTotal(order))}`, `Trạng thái: ${orderLabels[order.status]}`, order.paymentMethod ? `Phương thức: ${paymentLabels[order.paymentMethod]}` : '', '--------------------------------------', 'Dữ liệu mô phỏng phục vụ trải nghiệm giao diện.'].join('\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = `${order.code}.txt`; link.click(); URL.revokeObjectURL(url);
  }

  async function handleCreateOrder(resId: string, cust: string) {
    const trimmedCust = cust.trim() || undefined;
    const localId = resId ? actions.startResource(resId, trimmedCust) : actions.createOrder(trimmedCust);
    if (localId) {
      setCreating(false);
      chooseOrder(localId);
    }
    try {
      await ordersApi.createOrder({
        branchId: branch.id,
        resourceId: resId || undefined,
        customerName: cust.trim() || 'Khách lẻ',
      });
    } catch {
      // Backend chưa chạy, tiếp tục với state local
    }
  }

  async function handleAddItem(orderId: string, productId: string) {
    actions.addItem(orderId, productId);
    try {
      await ordersApi.addItemToOrder(orderId, { catalogItemId: productId, quantity: 1 });
    } catch {
      // Giữ optimistic client state
    }
  }

  async function handleQuantityChange(orderId: string, productId: string, nextQty: number) {
    actions.changeQuantity(orderId, productId, nextQty);
    try {
      if (nextQty <= 0) {
        await ordersApi.removeItemFromOrder(orderId, productId);
      } else {
        await ordersApi.updateItemQuantity(orderId, productId, nextQty);
      }
    } catch {
      // Giữ optimistic client state
    }
  }

  async function handleCheckout(orderId: string) {
    if (actions.checkout(orderId)) {
      setConfirmCheckout(false);
      setPaymentMethod('CASH');
      setCashReceived(String(total));
      setPaying(true);
    }
    try {
      await ordersApi.checkoutOrder(orderId);
    } catch {
      // Giữ optimistic client state
    }
  }

  async function handlePaymentConfirm(orderId: string, method: PaymentMethod) {
    const success = actions.payOrder(orderId, method);
    if (success) {
      setPaying(false);
    }
    try {
      const idempotencyKey = `pay-${orderId}-${Date.now()}`;
      await ordersApi.recordPayment(
        orderId,
        {
          paymentMethod: method,
          amountPaid: selected ? orderTotal(selected) : 0,
        },
        idempotencyKey
      );
    } catch {
      // Tiếp tục mô phỏng thanh toán
    }
  }

  async function handleCancelOrder(orderId: string, reason: string) {
    const success = actions.cancelOrder(orderId, reason);
    if (success) {
      setCancelling(false);
    }
    try {
      await ordersApi.cancelOrder(orderId, reason);
    } catch {
      // Tiếp tục xử lý local
    }
  }

  return <div className="stack">
    <PageHeader eyebrow="BÁN HÀNG & THANH TOÁN" title="Đơn hàng" description="Gọi món nhanh, phục vụ liền mạch, thanh toán rõ ràng." actions={<><div className="tabs rounded-xl border border-slate-200 bg-white p-1"><button className={`tab ${view === 'POS' ? 'active' : ''}`} onClick={() => setView('POS')}><LayoutGrid size={15} /> Bán hàng</button><button className={`tab ${view === 'LIST' ? 'active' : ''}`} onClick={() => setView('LIST')}><List size={16} /> Danh sách</button></div><Button onClick={() => { setCustomer(''); setResourceId(''); setCreating(true); }}><Plus size={17} /> Tạo đơn</Button></>} />

    {view === 'POS' ? <>
      <label className="active-order-picker field"><span>Chọn đơn để phục vụ ({activeOrders.length} đơn đang mở)</span><select className="select" value={selected?.id ?? ''} onChange={event => chooseOrder(event.target.value)}>{selected && !activeOrders.some(order => order.id === selected.id) && <option value={selected.id}>{selected.code} · {orderLabels[selected.status]}</option>}{activeOrders.map(order => <option key={order.id} value={order.id}>{resources.find(item => item.id === order.resourceId)?.name ?? 'Mang đi'} · {order.code} · {orderLabels[order.status]}</option>)}{!selected && <option value="">Chưa có đơn hàng</option>}</select></label>
      <div className="active-order-strip flex items-center gap-2 overflow-x-auto pb-1">
        {activeOrders.map(order => <button key={order.id} onClick={() => chooseOrder(order.id)} className={`flex shrink-0 items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${selected?.id === order.id ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-200 bg-white text-slate-500 hover:border-teal-300'}`}><span className={`h-1.5 w-1.5 rounded-full ${order.status === 'PENDING_PAYMENT' ? 'bg-amber-500' : 'bg-teal-500'}`} /><span className="font-semibold">{resources.find(item => item.id === order.resourceId)?.name || 'Mang đi'}</span><span className="text-xs opacity-65">{order.code}</span></button>)}
        {activeOrders.length === 0 && <span className="text-sm text-slate-500">Chưa có đơn đang phục vụ. Tạo đơn mới để bắt đầu.</span>}
      </div>
      <div className="pos-layout">
        <section className="panel self-start">
          <div className="panel-header"><div><h2 className="panel-title">Thực đơn</h2><p className="mt-1 text-xs text-slate-400">{products.filter(product => product.active).length} món đang phục vụ</p></div><SearchInput value={query} onChange={setQuery} placeholder="Tìm món, đồ uống..." /></div>
          <div className="filters overflow-x-auto px-5 pb-4"><button className={`filter-button ${category === 'ALL' ? 'active' : ''}`} onClick={() => setCategory('ALL')}>Tất cả</button>{categories.map(item => <button key={item} className={`filter-button ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}</div>
          {!editable && selected && <div className="mx-5 mb-4 rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">Đơn đã {selected.status === 'PENDING_PAYMENT' ? 'chốt để thanh toán' : selected.status === 'COMPLETED' ? 'thanh toán' : 'hủy'}. Tạo hoặc chọn đơn đang phục vụ để gọi món.</div>}
          {filteredProducts.length === 0 ? <EmptyState title="Không tìm thấy món" description="Thử một từ khóa khác hoặc chọn danh mục khác." /> : <div className="product-grid px-5 pb-5">{filteredProducts.map(product => {
            const Icon = productIcons[product.icon] || Coffee;
            const quantity = selected?.items.find(item => item.productId === product.id)?.quantity ?? 0;
            return <button key={product.id} className="product-card group text-left disabled:cursor-not-allowed disabled:opacity-60" disabled={!editable} onClick={() => selected && handleAddItem(selected.id, product.id)} aria-label={`Thêm ${product.name}, ${money(product.price)}`}>
              <div className="product-art" style={{ backgroundColor: product.color }}><span className="absolute h-24 w-24 rounded-full bg-white/40" /><Icon size={44} strokeWidth={1.15} className="relative text-slate-700 transition-transform group-hover:-rotate-6 group-hover:scale-110" />{quantity > 0 && <span className="absolute right-3 top-3 flex h-6 min-w-6 items-center justify-center rounded-full bg-teal-700 px-1 text-[11px] font-bold text-white">{quantity}</span>}</div>
              <div className="p-3.5"><div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">{product.category}</div><h3 className="min-h-10 text-sm font-semibold leading-5 text-slate-800">{product.name}</h3><div className="mt-3 flex items-center justify-between"><span className="text-sm font-semibold text-teal-700">{money(product.price)}</span><span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-teal-700 group-hover:text-white"><Plus size={14} /></span></div></div>
            </button>;
          })}</div>}
        </section>

        <aside className="panel cart-panel self-start">
          {!selected ? <EmptyState title="Sẵn sàng cho đơn đầu tiên" description="Tạo đơn mang đi hoặc nhận một bàn / phòng để gọi món." action={<Button onClick={() => setCreating(true)}><Plus size={16} /> Tạo đơn hàng</Button>} /> : <>
            <div className="panel-header"><div><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">CHI TIẾT ĐƠN HÀNG</div><h2 className="panel-title">{resource?.name || 'Đơn mang đi'}</h2></div><Badge tone={orderTones[selected.status]}>{orderLabels[selected.status]}</Badge></div>
            <div className="border-y border-slate-100 bg-slate-50/70 px-5 py-3"><div className="flex justify-between text-xs"><span className="font-semibold text-slate-600">{selected.code}</span><span className="text-slate-400">{shortTime(selected.createdAt)}</span></div><div className="mt-1.5 text-xs text-slate-500">{selected.customer || 'Khách lẻ'} · {itemCount} món</div></div>
            {activeSession && <div className="mx-5 mt-4 flex items-center justify-between rounded-lg bg-teal-50 px-3 py-2.5 text-xs text-teal-700"><span className="flex items-center gap-1.5"><Clock3 size={14} /> Phiên đang chạy</span><span className="font-mono font-semibold">{duration(activeSession.startedAt)}</span></div>}
            <div className="max-h-[420px] min-h-36 overflow-y-auto px-5 py-1">
              {selected.items.length === 0 ? <div className="flex flex-col items-center justify-center gap-2 py-9 text-center"><ShoppingBag size={28} strokeWidth={1.3} className="text-slate-300" /><p className="text-sm text-slate-500">Chưa có món trong đơn</p><p className="text-xs text-slate-400">Chọn món từ thực đơn bên cạnh.</p></div> : selected.items.map(item => <div key={item.productId} className="cart-item"><div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-medium text-slate-700">{item.name}</h3><span className="text-xs text-slate-400">{money(item.price)} / món</span></div><strong className="whitespace-nowrap text-sm font-semibold">{money(item.price * item.quantity)}</strong></div><div className="mt-2.5 flex items-center justify-between">{editable ? <div className="qty-control"><button aria-label={`Giảm ${item.name}`} onClick={() => handleQuantityChange(selected.id, item.productId, item.quantity - 1)}><Minus size={12} /></button><span>{item.quantity}</span><button aria-label={`Tăng ${item.name}`} onClick={() => handleQuantityChange(selected.id, item.productId, item.quantity + 1)}><Plus size={12} /></button></div> : <span className="text-xs text-slate-500">Số lượng: {item.quantity}</span>}{editable && <button className="text-slate-300 hover:text-red-500" aria-label={`Xóa ${item.name}`} onClick={() => handleQuantityChange(selected.id, item.productId, 0)}><Trash2 size={14} /></button>}</div></div>)}
            </div>
            <div className="border-t border-dashed border-slate-200 p-5"><div className="summary-line"><span>Tiền món ({itemCount})</span><span>{money(itemSubtotal)}</span></div>{(timeCharge > 0 || activeSession) && <div className="summary-line"><span>Cước giờ {activeSession && '(tạm tính)'}</span><span>{money(timeCharge)}</span></div>}{(selected.taxRate ?? 0) > 0 && <div className="summary-line"><span>Thuế ({selected.taxRate}%)</span><span>{money(tax)}</span></div>}<div className="my-4 flex items-center justify-between border-t border-slate-100 pt-4"><span className="text-sm font-semibold">{activeSession ? 'Tạm tính' : 'Tổng thanh toán'}</span><strong className="text-2xl tracking-tight text-teal-700">{money(total)}</strong></div>
              {selected.status === 'OPEN' && <Button className="w-full" disabled={total <= 0} onClick={() => setConfirmCheckout(true)}><ReceiptText size={17} /> {activeSession ? 'Chốt phiên & thanh toán' : 'Chốt đơn & thanh toán'}</Button>}
              {selected.status === 'PENDING_PAYMENT' && <Button className="w-full" onClick={openPayment}><Wallet size={17} /> Thanh toán {money(orderTotal(selected))}</Button>}
              {selected.status === 'COMPLETED' && <div className="mb-3 flex items-center justify-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700"><CheckCheck size={18} /> Đã thanh toán · {selected.paymentMethod ? paymentLabels[selected.paymentMethod] : 'Giao dịch mẫu'}</div>}
              {selected.status === 'CANCELLED' && <div className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-600">Đơn đã hủy{selected.cancelReason ? `: ${selected.cancelReason}` : ''}</div>}
              <div className="mt-3 flex justify-between gap-2">{(selected.status === 'OPEN' || selected.status === 'PENDING_PAYMENT') && <Button variant="ghost" size="sm" onClick={() => { setCancelReason(''); setCancelling(true); }}><X size={14} /> Hủy đơn</Button>}{!activeSession && selected.status !== 'CANCELLED' && <Button variant="ghost" size="sm" onClick={() => downloadReceipt(selected)}><Download size={14} /> Tải phiếu mẫu</Button>}</div>
            </div>
          </>}
        </aside>
      </div>
    </> : <section className="panel">
      <div className="toolbar flex-wrap"><div className="filters"><button className={`filter-button ${status === 'ALL' ? 'active' : ''}`} onClick={() => { setStatus('ALL'); setOrderPage(1); }}>Tất cả ({orders.length})</button>{Object.entries(orderLabels).map(([value, label]) => <button key={value} className={`filter-button ${status === value ? 'active' : ''}`} onClick={() => { setStatus(value); setOrderPage(1); }}>{label}</button>)}</div><SearchInput value={orderQuery} onChange={value => { setOrderQuery(value); setOrderPage(1); }} placeholder="Tìm mã đơn, khách, bàn..." /></div>
      {filteredOrders.length === 0 ? <EmptyState title="Chưa có đơn hàng phù hợp" description="Thử thay đổi bộ lọc hoặc tạo một đơn hàng mới." /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Đơn hàng</th><th>Khách hàng / Không gian</th><th>Thời gian</th><th>Số món</th><th>Tổng tiền</th><th>Trạng thái</th><th /></tr></thead><tbody>{visibleOrders.map(order => <tr key={order.id}><td><span className="cell-main">{order.code}</span><div className="cell-sub">{order.paymentMethod ? paymentLabels[order.paymentMethod] : 'Chưa thanh toán'}</div></td><td><div className="cell-main">{order.customer}</div><div className="cell-sub">{resources.find(item => item.id === order.resourceId)?.name || 'Mang đi'}</div></td><td>{shortTime(order.createdAt)}<div className="cell-sub">{new Date(order.createdAt).toLocaleDateString('vi-VN')}</div></td><td>{order.items.reduce((sum, item) => sum + item.quantity, 0)}</td><td className="font-semibold">{money(orderTotal(order))}{sessions.some(session => session.orderId === order.id && session.status === 'ACTIVE') && <div className="cell-sub">Chưa chốt cước giờ</div>}</td><td><Badge tone={orderTones[order.status]}>{orderLabels[order.status]}</Badge></td><td><button aria-label={`Xem đơn ${order.code}`} className="icon-button" onClick={() => chooseOrder(order.id)}><ArrowUpRight size={17} /></button></td></tr>)}</tbody></table></div>}
      {filteredOrders.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4"><span className="text-xs text-slate-500">Hiển thị {(currentPage - 1) * 12 + 1}–{Math.min(currentPage * 12, filteredOrders.length)} / {filteredOrders.length} đơn hàng</span><div className="flex items-center gap-3"><Button variant="secondary" size="sm" disabled={currentPage === 1} onClick={() => setOrderPage(currentPage - 1)} aria-label="Trang đơn hàng trước"><ChevronLeft size={15} /></Button><span className="text-xs text-slate-500">Trang {currentPage} / {pageCount}</span><Button variant="secondary" size="sm" disabled={currentPage === pageCount} onClick={() => setOrderPage(currentPage + 1)} aria-label="Trang đơn hàng tiếp theo"><ChevronRight size={15} /></Button></div></div>}
    </section>}

    {creating && <Modal title="Tạo đơn hàng" description="Chọn hình thức phục vụ cho đơn hàng mới." onClose={() => setCreating(false)}><form className="stack" onSubmit={event => { event.preventDefault(); handleCreateOrder(resourceId, customer); }}><label className="field"><span className="label">Không gian phục vụ</span><select className="select" value={resourceId} onChange={event => setResourceId(event.target.value)}><option value="">Đơn mang đi / không gắn bàn</option>{resources.filter(item => item.status === 'AVAILABLE' || item.status === 'RESERVED').map(item => <option key={item.id} value={item.id}>{item.name} · {item.zone}{item.type !== 'TABLE' ? ` · ${money(item.hourlyRate)}/giờ` : ''}</option>)}</select></label><label className="field"><span className="label">Tên khách hàng <span className="font-normal text-slate-400">(không bắt buộc)</span></span><input autoFocus className="input" value={customer} onChange={event => setCustomer(event.target.value)} placeholder="Khách lẻ" maxLength={100} /></label>{resourceId && resources.find(item => item.id === resourceId)?.type !== 'TABLE' && <p className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-700">Phiên tính giờ sẽ bắt đầu ngay khi tạo đơn cho bàn bi-a hoặc phòng karaoke này.</p>}<Button type="submit" className="w-full"><Plus size={16} /> Tạo đơn & gọi món</Button></form></Modal>}
    {confirmCheckout && selected && <Modal title={activeSession ? 'Chốt phiên & đơn hàng' : 'Chốt đơn hàng'} description="Kiểm tra lần cuối trước khi chuyển sang thanh toán." onClose={() => setConfirmCheckout(false)}><div className="stack"><div className="rounded-xl bg-slate-50 p-5"><div className="flex justify-between text-sm"><span>{selected.code}</span><span>{resource?.name || 'Mang đi'}</span></div><div className="mt-5 flex justify-between"><span className="muted">Tổng tạm tính</span><strong className="text-xl text-teal-700">{money(total)}</strong></div></div><p className="text-sm leading-relaxed text-slate-500">Sau khi chốt, đơn không thể thêm hoặc sửa món.{activeSession && ' Đồng hồ của phiên sẽ dừng và cước giờ được tính tại thời điểm xác nhận.'} Bàn / phòng được trả trống khi thanh toán thành công.</p><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirmCheckout(false)}>Kiểm tra lại</Button><Button onClick={() => handleCheckout(selected.id)}><Check size={16} /> Xác nhận chốt</Button></div></div></Modal>}
    {paying && selected?.status === 'PENDING_PAYMENT' && <Modal title="Thanh toán đơn hàng" description={`${selected.code} · ${resource?.name || 'Đơn mang đi'}`} onClose={() => setPaying(false)}><div className="stack"><div className="rounded-xl bg-teal-50 p-5 text-center"><p className="text-xs font-medium text-teal-700">TỔNG THANH TOÁN</p><p className="mt-2 text-3xl font-semibold tracking-tight text-teal-800">{money(orderTotal(selected))}</p></div><div className="grid grid-cols-3 gap-2">{(['CASH', 'TRANSFER', 'CARD'] as const).map(method => { const Icon = method === 'CASH' ? Banknote : method === 'CARD' ? CreditCard : Wallet; return <button key={method} className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-xs font-medium ${paymentMethod === method ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-200 text-slate-500'}`} onClick={() => setPaymentMethod(method)}><Icon size={20} />{paymentLabels[method]}</button>; })}</div>{paymentMethod === 'CASH' && <><label className="field"><span className="label">Tiền khách đưa (₫)</span><input className="input" type="number" min={orderTotal(selected)} step={1000} value={cashReceived} onChange={event => setCashReceived(event.target.value)} /></label><div className="summary-line"><span>Tiền thừa trả khách</span><strong className="text-slate-800">{money(Math.max(0, Number(cashReceived) - orderTotal(selected)))}</strong></div>{Number(cashReceived) < orderTotal(selected) && <p className="text-xs text-amber-700">Số tiền khách đưa chưa đủ thanh toán.</p>}</>}<p className="rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">Đây là thanh toán mô phỏng để trải nghiệm giao diện. Không phát sinh thu tiền, chuyển khoản hoặc giao dịch thẻ thực tế.</p><Button className="w-full" disabled={paymentMethod === 'CASH' && (!Number.isFinite(Number(cashReceived)) || Number(cashReceived) < orderTotal(selected))} onClick={() => handlePaymentConfirm(selected.id, paymentMethod)}><CheckCheck size={17} /> Xác nhận thanh toán mẫu</Button></div></Modal>}
    {cancelling && selected && <Modal title="Hủy đơn hàng" description="Thao tác quản lý trong bản demo. Lịch sử hủy được lưu lại." onClose={() => setCancelling(false)}><form className="stack" onSubmit={event => { event.preventDefault(); handleCancelOrder(selected.id, cancelReason); }}><p className="text-sm leading-relaxed text-slate-500">Hủy đơn {selected.code} sẽ dừng phiên đang chạy và trả bàn / phòng về trạng thái sẵn sàng. Đơn có món đã phục vụ cần được quản lý kiểm tra trước khi hủy trong hệ thống thực tế.</p><label className="field"><span className="label">Lý do hủy</span><textarea className="textarea" required rows={3} maxLength={500} value={cancelReason} onChange={event => setCancelReason(event.target.value)} placeholder="Ví dụ: Tạo nhầm đơn hàng" /></label><div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setCancelling(false)}>Giữ đơn hàng</Button><Button variant="danger" type="submit" disabled={!cancelReason.trim()}><Trash2 size={15} /> Xác nhận hủy</Button></div></form></Modal>}
  </div>;
}
