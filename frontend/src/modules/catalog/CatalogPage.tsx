import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Coffee, CupSoda, Utensils, Sandwich, GlassWater, CakeSlice, Croissant, Package, Plus, Pencil, LayoutGrid, List, Check, CircleDollarSign, Tag, Power } from 'lucide-react';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput, StatCard } from '@/shared/components/ui';
import { money, useWorkspace } from '@/shared/store/workspace';
import type { Product } from '@/shared/store/workspace';

const productIcons = { Coffee, CupSoda, Utensils, Sandwich, GlassWater, CakeSlice, Croissant, Package };
const palette = ['#eedfce', '#d9e9c9', '#dcecf4', '#ffe5cb', '#fff0c8', '#f4dcd9'];
const defaults = ['Cà phê', 'Trà & nước ép', 'Đồ ăn', 'Nước đóng chai', 'Dịch vụ'];
const blankProduct = (): Product => ({ id: crypto.randomUUID(), name: '', category: 'Cà phê', price: 35000, unit: 'ly', active: true, color: palette[0], icon: 'Coffee' });

function ProductSymbol({ product, large = false }: { product: Product; large?: boolean }) {
  const Icon = productIcons[product.icon as keyof typeof productIcons] ?? Package;
  return <div className={`flex shrink-0 items-center justify-center rounded-2xl ${large ? 'h-24 w-full' : 'h-11 w-11'}`} style={{ color: '#47614f', background: product.color }}><Icon size={large ? 40 : 21} strokeWidth={1.5} /></div>;
}

export function CatalogPage() {
  const { state, actions } = useWorkspace();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Tất cả');
  const [status, setStatus] = useState('all');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [editing, setEditing] = useState<Product | null>(null);
  const [error, setError] = useState('');
  const categories = useMemo(() => [...new Set([...defaults, ...state.products.map(p => p.category)])], [state.products]);
  const visible = state.products.filter(p => (category === 'Tất cả' || p.category === category) && (status === 'all' || p.active === (status === 'active')) && `${p.name} ${p.category}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')));

  function edit(product: Product) { setError(''); setEditing({ ...product }); }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() || !editing.category.trim() || !editing.unit.trim()) { setError('Vui lòng nhập tên sản phẩm, nhóm hàng và đơn vị tính.'); return; }
    if (!Number.isFinite(editing.price) || editing.price < 0 || editing.price > 100000000) { setError('Giá bán phải từ 0 đến 100.000.000 đ.'); return; }
    actions.saveProduct({ ...editing, name: editing.name.trim(), category: editing.category.trim(), unit: editing.unit.trim(), price: Math.round(editing.price) });
    setEditing(null);
  }

  return <div className="stack">
    <PageHeader eyebrow="QUẢN LÝ KINH DOANH" title="Danh mục sản phẩm" description="Một danh mục thống nhất cho món ăn, đồ uống và dịch vụ của bạn." actions={<Button onClick={() => edit(blankProduct())}><Plus size={17} /> Thêm sản phẩm</Button>} />
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <StatCard label="Tổng sản phẩm" value={String(state.products.length)} detail="Trong danh mục doanh nghiệp" icon={Package} />
      <StatCard label="Đang kinh doanh" value={String(state.products.filter(p => p.active).length)} detail="Sẵn sàng xuất hiện tại quầy bán hàng" icon={CircleDollarSign} tone="green" />
      <StatCard label="Nhóm sản phẩm" value={String(new Set(state.products.map(p => p.category)).size)} detail="Sắp xếp để tìm món nhanh hơn" icon={Tag} />
    </div>
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <SearchInput value={search} onChange={setSearch} placeholder="Tìm tên sản phẩm, nhóm hàng..." />
        <div className="inline">
          <select aria-label="Lọc trạng thái sản phẩm" className="select" value={status} onChange={e => setStatus(e.target.value)}><option value="all">Tất cả trạng thái</option><option value="active">Đang kinh doanh</option><option value="inactive">Tạm ngưng</option></select>
          <div className="flex rounded-lg border border-slate-200 p-1">
            <button className={`icon-button ${view === 'grid' ? 'bg-slate-100 text-slate-900' : ''}`} aria-label="Xem dạng thẻ" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid size={17} /></button>
            <button className={`icon-button ${view === 'list' ? 'bg-slate-100 text-slate-900' : ''}`} aria-label="Xem dạng danh sách" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={17} /></button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 px-5 py-4">{['Tất cả', ...categories].map(item => <button key={item} className={`filter-button ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)}>{item}<span className="ml-2 opacity-60">{item === 'Tất cả' ? state.products.length : state.products.filter(p => p.category === item).length}</span></button>)}</div>
      {visible.length === 0 ? <EmptyState title="Chưa tìm thấy sản phẩm" description="Thử từ khóa khác hoặc thêm sản phẩm đầu tiên cho nhóm này." action={<Button variant="secondary" onClick={() => { setSearch(''); setCategory('Tất cả'); setStatus('all'); }}>Xóa bộ lọc</Button>} /> : view === 'grid' ? <div className="grid grid-cols-1 gap-4 p-5 pt-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {visible.map(product => <article key={product.id} className="rounded-xl border border-slate-200/80 p-3 transition hover:border-slate-300 hover:shadow-sm">
          <button className="w-full text-left" onClick={() => edit(product)} aria-label={`Chỉnh sửa ${product.name}`}><ProductSymbol product={product} large /><div className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{product.category}</div><h3 className="text-sm font-semibold text-slate-800">{product.name}</h3></button>
          <div className="mt-3 flex items-center justify-between"><div><span className="text-base font-bold text-slate-900">{money(product.price)}</span><span className="ml-1 text-xs text-slate-400">/ {product.unit}</span></div><button className="icon-button" aria-label={`Chỉnh sửa ${product.name}`} onClick={() => edit(product)}><Pencil size={15} /></button></div>
          <div className="mt-3 border-t border-slate-100 pt-3"><Badge tone={product.active ? 'green' : 'neutral'}>{product.active ? 'Đang kinh doanh' : 'Tạm ngưng'}</Badge></div>
        </article>)}
      </div> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Sản phẩm</th><th>Nhóm hàng</th><th>Giá bán</th><th>Trạng thái</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>{visible.map(product => <tr key={product.id}><td><div className="flex items-center gap-3"><ProductSymbol product={product} /><div><div className="cell-main">{product.name}</div><div className="cell-sub">Đơn vị: {product.unit}</div></div></div></td><td>{product.category}</td><td className="font-semibold">{money(product.price)}</td><td><Badge tone={product.active ? 'green' : 'neutral'}>{product.active ? 'Đang kinh doanh' : 'Tạm ngưng'}</Badge></td><td><Button variant="ghost" size="sm" onClick={() => edit(product)}><Pencil size={14} /> Sửa</Button></td></tr>)}</tbody></table></div>}
      <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">Hiển thị {visible.length} / {state.products.length} sản phẩm</div>
    </section>
    {editing && <Modal title={state.products.some(p => p.id === editing.id) ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'} description="Thông tin này sẽ xuất hiện trong danh mục bán hàng." onClose={() => setEditing(null)}>
      <form className="stack" onSubmit={save}>
        <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4"><div className="w-24"><ProductSymbol product={editing} large /></div><div><div className="text-sm font-semibold text-slate-800">{editing.name || 'Sản phẩm mới'}</div><div className="mt-1 text-sm text-slate-500">{money(editing.price || 0)} / {editing.unit || 'đơn vị'}</div></div></div>
        <label className="field"><span className="label">Tên sản phẩm <span className="text-rose-500">*</span></span><input className="input" autoFocus required maxLength={100} value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="Ví dụ: Cà phê sữa đá" /></label>
        <div className="form-grid"><label className="field"><span className="label">Nhóm sản phẩm *</span><input className="input" list="catalog-categories" required value={editing.category} onChange={e => setEditing({ ...editing, category: e.target.value })} /><datalist id="catalog-categories">{categories.map(c => <option key={c} value={c} />)}</datalist></label><label className="field"><span className="label">Đơn vị tính *</span><input className="input" required maxLength={20} value={editing.unit} onChange={e => setEditing({ ...editing, unit: e.target.value })} placeholder="ly, phần, chai..." /></label></div>
        <label className="field"><span className="label">Giá bán (VNĐ) *</span><input className="input" type="number" min={0} max={100000000} step={1} required value={editing.price} onChange={e => setEditing({ ...editing, price: Number(e.target.value) })} /></label>
        <div className="form-grid"><div className="field"><span className="label">Biểu tượng</span><div className="flex flex-wrap gap-1">{Object.entries(productIcons).map(([name, Icon]) => <button key={name} type="button" aria-label={`Chọn biểu tượng ${name}`} aria-pressed={editing.icon === name} className={`icon-button ${editing.icon === name ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-300' : ''}`} onClick={() => setEditing({ ...editing, icon: name })}><Icon size={19} /></button>)}</div></div><div className="field"><span className="label">Màu nhận diện</span><div className="flex gap-2 py-1">{palette.map(color => <button key={color} type="button" className="flex h-7 w-7 items-center justify-center rounded-full text-white outline-offset-2 focus:outline-2" style={{ background: color }} aria-label={`Chọn màu ${color}`} aria-pressed={editing.color === color} onClick={() => setEditing({ ...editing, color })}>{editing.color === color && <Check size={15} />}</button>)}</div></div></div>
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 p-4"><div className="flex items-center gap-3"><Power size={19} className="text-slate-400" /><div><div className="text-sm font-semibold">Đang kinh doanh</div><div className="mt-1 text-xs text-slate-500">Tắt để ẩn sản phẩm khỏi danh mục bán hàng.</div></div></div><input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={editing.active} onChange={e => setEditing({ ...editing, active: e.target.checked })} /></label>
        {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><Button type="button" variant="secondary" onClick={() => setEditing(null)}>Hủy</Button><Button type="submit"><Check size={16} /> Lưu sản phẩm</Button></div>
      </form>
    </Modal>}
  </div>;
}

export default CatalogPage;
