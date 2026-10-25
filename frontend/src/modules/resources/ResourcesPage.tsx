import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Armchair, Check, CircleDot, Clock3, LayoutGrid, Map as MapIcon, Mic2, Plus, Users, Wrench } from 'lucide-react';
import { FloorPlanView } from './FloorPlanView';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { duration, money, orderTotal, sessionCharge, useWorkspace, type Resource } from '@/shared/store/workspace';

const typeLabels: Record<Resource['type'], string> = { TABLE: 'Bàn ăn & cà phê', BILLIARDS: 'Bàn bi-a', KARAOKE: 'Phòng karaoke' };
const statusLabels: Record<Resource['status'], string> = { AVAILABLE: 'Sẵn sàng', OCCUPIED: 'Đang phục vụ', RESERVED: 'Đã đặt trước', MAINTENANCE: 'Bảo trì' };
const statusTones = { AVAILABLE: 'green', OCCUPIED: 'blue', RESERVED: 'amber', MAINTENANCE: 'neutral' } as const;
const resourceIcons = { TABLE: Armchair, BILLIARDS: CircleDot, KARAOKE: Mic2 };

export function ResourcesPage() {
  const { state, resources, orders, sessions, actions } = useWorkspace();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [type, setType] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [view, setView] = useState<'MAP' | 'CARDS'>('MAP');
  const [editingFloor, setEditingFloor] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [customer, setCustomer] = useState('');
  const [newType, setNewType] = useState<Resource['type']>('TABLE');
  const [, setTick] = useState(0);
  useEffect(() => { setQuery(searchParams.get('q') ?? ''); }, [searchParams]);
  useEffect(() => { const timer = window.setInterval(() => setTick(value => value + 1), 30_000); return () => window.clearInterval(timer); }, []);
  const selected = resources.find(resource => resource.id === selectedId);
  const filtered = resources.filter(resource => (type === 'ALL' || resource.type === type) && (status === 'ALL' || resource.status === status) && `${resource.name} ${resource.zone}`.toLocaleLowerCase('vi').includes(query.toLocaleLowerCase('vi')));
  const matchingZones = [...new Set(filtered.map(resource => resource.zone))];
  const focusZone = (query.trim() || type !== 'ALL' || status !== 'ALL') && matchingZones.length === 1 ? matchingZones[0] : undefined;
  const selectedOrder = selected && orders.find(order => order.resourceId === selected.id && (order.status === 'OPEN' || order.status === 'PENDING_PAYMENT'));

  function start(resource: Resource) {
    const orderId = actions.startResource(resource.id, customer.trim() || undefined);
    if (orderId) navigate(`/orders?order=${orderId}`);
  }

  function addResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const saved = actions.addResource({ name: String(form.get('name')).trim(), zone: String(form.get('zone')).trim(), capacity: Number(form.get('capacity')), type: newType, hourlyRate: newType === 'TABLE' ? 0 : Number(form.get('hourlyRate')), status: 'AVAILABLE' });
    if (saved) setAdding(false);
  }

  return (
    <div className={`stack resources-page ${view === 'MAP' ? 'resources-map-mode' : ''}`}>
      <PageHeader eyebrow="VẬN HÀNH CHI NHÁNH" title="Bàn & phòng" description="Nhận diện đúng vị trí. Phục vụ đúng không gian." actions={<><div className="tabs resource-view-switch" role="group" aria-label="Kiểu hiển thị bàn phòng"><button className={`tab ${view === 'MAP' ? 'active' : ''}`} disabled={editingFloor} aria-pressed={view === 'MAP'} onClick={() => setView('MAP')}><MapIcon size={16} />Sơ đồ</button><button className={`tab ${view === 'CARDS' ? 'active' : ''}`} disabled={editingFloor} title={editingFloor ? 'Lưu hoặc hủy bố trí trước khi đổi chế độ xem' : 'Xem dạng thẻ'} aria-pressed={view === 'CARDS'} onClick={() => setView('CARDS')}><LayoutGrid size={16} />Dạng thẻ</button></div><Button disabled={editingFloor} onClick={() => setAdding(true)}><Plus size={17} /> Thêm bàn / phòng</Button></>} />
      <div className="resource-status-grid grid grid-cols-2 gap-3 xl:grid-cols-4">
        {(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE'] as const).map(item => {
          const Icon = item === 'AVAILABLE' ? Check : item === 'OCCUPIED' ? Users : item === 'RESERVED' ? Clock3 : Wrench;
          return <button key={item} onClick={() => setStatus(status === item ? 'ALL' : item)} className={`panel resource-summary flex items-center gap-4 px-5 py-4 text-left transition-all ${status === item ? 'ring-2 ring-teal-600' : 'hover:border-teal-300'}`}>
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item === 'AVAILABLE' ? 'bg-emerald-50 text-emerald-600' : item === 'OCCUPIED' ? 'bg-blue-50 text-blue-600' : item === 'RESERVED' ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'}`}><Icon size={20} /></span>
            <span><span className="block text-2xl font-semibold tracking-tight text-slate-900">{resources.filter(resource => resource.status === item).length.toString().padStart(2, '0')}</span><span className="text-xs text-slate-500">{statusLabels[item]}</span></span>
          </button>;
        })}
      </div>
      <section className="panel">
        <div className="toolbar flex-wrap">
          <div className="tabs resource-type-tabs"><button className={`tab ${type === 'ALL' ? 'active' : ''}`} onClick={() => setType('ALL')}><LayoutGrid size={15} /> Tất cả</button>{Object.entries(typeLabels).map(([value, label]) => <button className={`tab ${type === value ? 'active' : ''}`} onClick={() => setType(value)} key={value}>{label}</button>)}</div>
          <select className="select resource-type-select" aria-label="Lọc loại bàn phòng trên sơ đồ" value={type} onChange={(event) => setType(event.target.value)}><option value="ALL">Tất cả loại</option>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <SearchInput value={query} onChange={setQuery} placeholder="Tìm tên bàn, phòng, khu vực..." />
        </div>
        <div className="resource-list-meta flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-500"><span>{filtered.length} không gian {status !== 'ALL' && `· ${statusLabels[status as Resource['status']]}`}</span>{status !== 'ALL' ? <button className="font-semibold text-teal-700" onClick={() => setStatus('ALL')}>Bỏ lọc trạng thái</button> : <span>Chọn một bàn hoặc phòng để thao tác</span>}</div>
        {view === 'MAP' ? <FloorPlanView matchingIds={new Set(filtered.map((resource) => resource.id))} focusZone={focusZone} focusKey={`${query}|${type}|${status}`} onResourceSelect={(id) => { setSelectedId(id); setCustomer(''); }} onEditingChange={setEditingFloor} /> : filtered.length === 0 ? <EmptyState title="Không tìm thấy bàn / phòng" description="Thử đổi từ khóa hoặc bộ lọc để xem các không gian khác." action={<Button variant="secondary" onClick={() => { setQuery(''); setStatus('ALL'); setType('ALL'); }}>Xóa bộ lọc</Button>} /> : <div className="resource-grid px-5 pb-5">
          {filtered.map(resource => {
            const Icon = resourceIcons[resource.type];
            const order = orders.find(item => item.resourceId === resource.id && (item.status === 'OPEN' || item.status === 'PENDING_PAYMENT'));
            const session = sessions.find(item => item.resourceId === resource.id && item.status === 'ACTIVE');
            return <button key={resource.id} className={`resource-card group text-left ${resource.status.toLowerCase()}`} onClick={() => { setSelectedId(resource.id); setCustomer(''); }}>
              <div className="flex items-start justify-between gap-2"><div className="resource-symbol"><Icon size={26} strokeWidth={1.5} /></div><Badge tone={statusTones[resource.status]}>{statusLabels[resource.status]}</Badge></div>
              <div className="mt-5 flex items-center justify-between"><h3 className="text-base font-semibold tracking-tight">{resource.name}</h3><ArrowUpRight size={17} className="text-slate-300 transition-colors group-hover:text-teal-600" /></div>
              <div className="resource-meta"><span>{resource.zone}</span><span className="inline-flex items-center gap-1"><Users size={12} /> {resource.capacity} người</span></div>
              <div className="resource-footer">{order ? <><span className="inline-flex items-center gap-1.5">{session ? <><Clock3 size={13} /> {duration(session.startedAt)}</> : order.status === 'PENDING_PAYMENT' ? 'Chờ thanh toán' : order.customer || 'Khách lẻ'}</span><strong title={session ? 'Tổng tạm tính gồm tiền món và cước giờ' : 'Tổng tiền đơn hàng'}>{money(orderTotal(session ? { ...order, timeCharge: sessionCharge(session) } : order))}</strong></> : <><span>{resource.status === 'MAINTENANCE' ? 'Tạm ngừng phục vụ' : resource.status === 'RESERVED' ? 'Chờ khách nhận bàn' : 'Sẵn sàng đón khách'}</span>{resource.hourlyRate > 0 && <strong>{money(resource.hourlyRate)}<span className="font-normal">/h</span></strong>}</>}</div>
            </button>;
          })}
        </div>}
      </section>
      {selected && <Modal title={selected.name} description={`${typeLabels[selected.type]} · ${selected.zone} · Tối đa ${selected.capacity} người`} onClose={() => setSelectedId(undefined)}><div className="stack">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4"><Badge tone={statusTones[selected.status]}>{statusLabels[selected.status]}</Badge><span className="text-sm font-semibold">{selected.hourlyRate ? `${money(selected.hourlyRate)} / giờ` : 'Không tính cước giờ'}</span></div>
        {selectedOrder ? <><div className="rounded-xl border border-slate-200 p-4"><div className="flex justify-between text-sm"><span className="muted">Đơn đang phục vụ</span><strong>{selectedOrder.code}</strong></div><div className="mt-3 flex justify-between text-sm"><span className="muted">Khách hàng</span><span>{selectedOrder.customer || 'Khách lẻ'}</span></div></div><Button className="w-full" onClick={() => navigate(`/orders?order=${selectedOrder.id}`)}>Mở đơn hàng <ArrowUpRight size={16} /></Button></> : (selected.status === 'AVAILABLE' || selected.status === 'RESERVED') ? <><label className="field"><span className="label">Tên khách hàng <span className="font-normal text-slate-400">(không bắt buộc)</span></span><input className="input" placeholder="Ví dụ: Anh Minh" value={customer} onChange={event => setCustomer(event.target.value)} /></label><Button className="w-full" onClick={() => start(selected)}>{selected.type === 'TABLE' ? 'Nhận bàn & tạo đơn' : 'Bắt đầu phiên sử dụng'} <ArrowUpRight size={16} /></Button><div className="grid grid-cols-2 gap-3">{selected.status === 'AVAILABLE' ? <><Button variant="secondary" onClick={() => { actions.setResourceStatus(selected.id, 'RESERVED'); setSelectedId(undefined); }}><Clock3 size={16} /> Đặt trước</Button><Button variant="secondary" onClick={() => { actions.setResourceStatus(selected.id, 'MAINTENANCE'); setSelectedId(undefined); }}><Wrench size={16} /> Bảo trì</Button></> : <Button variant="secondary" className="col-span-2" onClick={() => { actions.setResourceStatus(selected.id, 'AVAILABLE'); setSelectedId(undefined); }}>Hủy đặt trước</Button>}</div></> : selected.status === 'MAINTENANCE' ? <><p className="muted text-sm">Khi không gian đã sẵn sàng đón khách, hãy chuyển lại trạng thái phục vụ.</p><Button onClick={() => { actions.setResourceStatus(selected.id, 'AVAILABLE'); setSelectedId(undefined); }}><Check size={16} /> Hoàn tất bảo trì</Button></> : <p className="muted text-sm">Không gian đang phục vụ. Kiểm tra đơn hàng liên quan trước khi thay đổi trạng thái.</p>}
      </div></Modal>}
      {adding && <Modal title="Thêm bàn / phòng" description="Tạo không gian phục vụ mới tại chi nhánh đang chọn." onClose={() => setAdding(false)}><form className="stack" onSubmit={addResource}>
        <label className="field"><span className="label">Tên bàn / phòng</span><input autoFocus required maxLength={60} name="name" className="input" placeholder="Ví dụ: Bàn bi-a 08" /></label>
        <div className="form-grid"><label className="field"><span className="label">Loại không gian</span><select className="select" value={newType} onChange={event => setNewType(event.target.value as Resource['type'])}>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="field"><span className="label">Khu vực</span><input required name="zone" className="input" placeholder="Ví dụ: Tầng 1" /></label></div>
        <div className="form-grid"><label className="field"><span className="label">Sức chứa (người)</span><input type="number" min={1} max={100} defaultValue={4} required name="capacity" className="input" /></label>{newType !== 'TABLE' && <label className="field"><span className="label">Giá mỗi giờ (₫)</span><input type="number" min={1000} step={1000} defaultValue={state.settings.hourlyRate} required name="hourlyRate" className="input" /></label>}</div>
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setAdding(false)}>Hủy</Button><Button type="submit"><Plus size={16} /> Thêm không gian</Button></div>
      </form></Modal>}
    </div>
  );
}
