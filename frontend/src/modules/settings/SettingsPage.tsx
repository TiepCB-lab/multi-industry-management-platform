import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Building2, Check, CheckCircle2, Clock3, Coffee, Info, MapPin, Plus, RotateCcw, Save, Settings2, Store } from 'lucide-react';
import { Badge, Button, Modal, PageHeader } from '@/shared/components/ui';
import { money, useWorkspace } from '@/shared/store/workspace';
import type { Settings } from '@/shared/store/workspace';

const industries: { value: Settings['industry']; label: string; description: string }[] = [
  { value: 'MIXED', label: 'Kinh doanh kết hợp', description: 'F&B, bi-a và karaoke trong cùng hệ thống' },
  { value: 'FNB', label: 'Nhà hàng & cà phê', description: 'Phục vụ tại bàn, gọi món và bán mang đi' },
  { value: 'BILLIARDS', label: 'Câu lạc bộ bi-a', description: 'Quản lý bàn, tính giờ và gọi món' },
  { value: 'KARAOKE', label: 'Karaoke', description: 'Quản lý phòng, tính giờ và dịch vụ' },
];

export function SettingsPage() {
  const { state, branchId, setBranchId, actions, notify } = useWorkspace();
  const [tab, setTab] = useState<'business' | 'pricing' | 'branches'>('business');
  const [draft, setDraft] = useState<Settings>({ ...state.settings });
  const [error, setError] = useState('');
  const [addingBranch, setAddingBranch] = useState(false);
  const [newBranch, setNewBranch] = useState({ name: '', address: '' });
  const [branchError, setBranchError] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState('');
  const [sampleMinutes, setSampleMinutes] = useState(75);
  useEffect(() => { setDraft({ ...state.settings }); }, [state.settings]);
  const changed = JSON.stringify(draft) !== JSON.stringify(state.settings);
  const safeBlock = Math.max(1, draft.blockMinutes || 1);
  const billedMinutes = Math.ceil(Math.max(sampleMinutes || 0, draft.minimumMinutes || 0) / safeBlock) * safeBlock;
  const sampleCharge = Math.round(billedMinutes * (draft.hourlyRate || 0) / 60);

  function changeTab(next: typeof tab) { setTab(next); setError(''); }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft.businessName.trim() || !draft.address.trim()) { setError('Vui lòng nhập tên doanh nghiệp và địa chỉ.'); return; }
    if (!Number.isFinite(draft.hourlyRate) || draft.hourlyRate < 0 || draft.hourlyRate > 100000000) { setError('Đơn giá giờ phải từ 0 đến 100.000.000 đ.'); return; }
    if (!Number.isInteger(draft.blockMinutes) || draft.blockMinutes < 1 || draft.blockMinutes > 120 || !Number.isInteger(draft.minimumMinutes) || draft.minimumMinutes < 0 || draft.minimumMinutes > 240) { setError('Block tính giờ phải từ 1–120 phút, thời gian tối thiểu từ 0–240 phút.'); return; }
    if (!Number.isFinite(draft.taxRate) || draft.taxRate < 0 || draft.taxRate > 30) { setError('Thuế suất phải từ 0% đến 30%.'); return; }
    actions.saveSettings({ ...draft, businessName: draft.businessName.trim(), phone: draft.phone.trim(), address: draft.address.trim(), hourlyRate: Math.round(draft.hourlyRate) });
    setError('');
  }
  function addBranch(event: FormEvent) {
    event.preventDefault();
    if (!newBranch.name.trim() || !newBranch.address.trim()) { setBranchError('Nhập đầy đủ tên và địa chỉ chi nhánh.'); return; }
    if (state.branches.some(b => b.name.toLocaleLowerCase('vi') === newBranch.name.trim().toLocaleLowerCase('vi'))) { setBranchError('Tên chi nhánh này đã tồn tại.'); return; }
    actions.addBranch({ name: newBranch.name.trim(), address: newBranch.address.trim() });
    setAddingBranch(false); setNewBranch({ name: '', address: '' });
  }

  return <div className="stack">
    <PageHeader eyebrow="QUẢN TRỊ DOANH NGHIỆP" title="Thiết lập không gian" description="Điều chỉnh thông tin doanh nghiệp và cách vận hành phù hợp với bạn." actions={changed && tab !== 'branches' ? <Badge tone="amber">Có thay đổi chưa lưu</Badge> : <Badge tone="green"><CheckCircle2 size={12} /> Đã đồng bộ cục bộ</Badge>} />
    <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav className="panel p-2" aria-label="Nhóm thiết lập">
        {([{ key: 'business', name: 'Thông tin doanh nghiệp', icon: Building2 }, { key: 'pricing', name: 'Giá & tính phí', icon: Settings2 }, { key: 'branches', name: 'Quản lý chi nhánh', icon: Store }] as const).map(item => <button key={item.key} onClick={() => changeTab(item.key)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-[13px] font-medium transition ${tab === item.key ? 'bg-emerald-50 text-emerald-800' : 'text-slate-500 hover:bg-slate-50'}`} aria-current={tab === item.key ? 'page' : undefined}><item.icon size={17} /><span>{item.name}</span></button>)}
        <div className="mx-3 my-3 border-t border-slate-100" /><div className="px-3 pb-3 text-xs leading-5 text-slate-400">Cấu hình dùng cho bản trải nghiệm trên trình duyệt hiện tại.</div>
      </nav>
      <div className="stack min-w-0">
        {tab === 'business' && <form className="panel" onSubmit={save}>
          <div className="panel-header"><div><h2 className="panel-title">Thông tin doanh nghiệp</h2><p className="mt-1 text-xs text-slate-400">Tên và thông tin liên hệ của đơn vị kinh doanh.</p></div><Building2 size={20} className="text-slate-400" /></div>
          <div className="stack p-6">
            <div className="flex items-center gap-4 rounded-xl bg-slate-50 p-4"><div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white"><Store size={27} strokeWidth={1.6} /></div><div><div className="text-base font-semibold text-slate-800">{draft.businessName || 'Doanh nghiệp của bạn'}</div><div className="mt-1 text-xs text-slate-500">{state.branches.length} chi nhánh · {industries.find(i => i.value === draft.industry)?.label}</div></div></div>
            <label className="field"><span className="label">Tên doanh nghiệp *</span><input className="input" required maxLength={100} value={draft.businessName} onChange={e => setDraft({ ...draft, businessName: e.target.value })} placeholder="Tên thương hiệu của bạn" /></label>
            <div className="form-grid"><label className="field"><span className="label">Số điện thoại liên hệ</span><input className="input" type="tel" maxLength={20} value={draft.phone} onChange={e => setDraft({ ...draft, phone: e.target.value })} placeholder="0901 234 567" /></label><label className="field"><span className="label">Mô hình kinh doanh</span><select className="select" value={draft.industry} onChange={e => setDraft({ ...draft, industry: e.target.value as Settings['industry'] })}>{industries.map(i => <option key={i.value} value={i.value}>{i.label}</option>)}</select></label></div>
            <label className="field"><span className="label">Địa chỉ doanh nghiệp *</span><textarea className="textarea" rows={2} required maxLength={250} value={draft.address} onChange={e => setDraft({ ...draft, address: e.target.value })} placeholder="Số nhà, tên đường, phường, thành phố" /></label>
            <div className="flex gap-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4"><Coffee size={19} className="mt-0.5 shrink-0 text-emerald-700" /><div><div className="text-sm font-medium text-emerald-900">{industries.find(i => i.value === draft.industry)?.label}</div><p className="mt-1 text-xs leading-5 text-emerald-700">{industries.find(i => i.value === draft.industry)?.description}. Lựa chọn này lưu thông tin mô hình kinh doanh; các màn hình hiện tại vẫn sẵn sàng để trải nghiệm.</p></div></div>
            {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4"><Button type="button" variant="secondary" disabled={!changed} onClick={() => { setDraft({ ...state.settings }); setError(''); }}>Hoàn tác</Button><Button type="submit" disabled={!changed}><Save size={16} /> Lưu thay đổi</Button></div>
        </form>}
        {tab === 'pricing' && <form className="panel" onSubmit={save}>
          <div className="panel-header"><div><h2 className="panel-title">Giá & quy tắc tính phí</h2><p className="mt-1 text-xs text-slate-400">Thiết lập mặc định cho những phiên sử dụng mới.</p></div><Clock3 size={20} className="text-slate-400" /></div>
          <div className="stack p-6">
            <div className="form-grid"><label className="field"><span className="label">Giá giờ gợi ý cho tài nguyên mới (VNĐ / giờ)</span><input className="input" type="number" required min={0} max={100000000} step={1} value={draft.hourlyRate} onChange={e => setDraft({ ...draft, hourlyRate: Number(e.target.value) })} /><span className="text-xs text-slate-400">Bàn/phòng hiện có giữ nguyên giá đã thiết lập.</span></label><label className="field"><span className="label">Thuế suất (%)</span><input className="input" type="number" required min={0} max={30} step={0.1} value={draft.taxRate} onChange={e => setDraft({ ...draft, taxRate: Number(e.target.value) })} /><span className="text-xs text-slate-400">Áp dụng lên giá trị trước thuế của đơn hàng.</span></label></div>
            <div className="form-grid"><label className="field"><span className="label">Block tính giờ (phút)</span><select className="select" value={draft.blockMinutes} onChange={e => setDraft({ ...draft, blockMinutes: Number(e.target.value) })}>{[1, 5, 10, 15, 30, 60].map(n => <option key={n} value={n}>{n} phút {n === 1 ? '· Tính theo phút' : ''}</option>)}</select></label><label className="field"><span className="label">Thời gian tối thiểu (phút)</span><input className="input" type="number" required min={0} max={240} step={1} value={draft.minimumMinutes} onChange={e => setDraft({ ...draft, minimumMinutes: Number(e.target.value) })} /></label></div>
            <div className="flex items-start gap-3 rounded-xl bg-blue-50/70 p-4"><Info size={18} className="mt-0.5 shrink-0 text-blue-600" /><p className="text-xs leading-5 text-blue-800">Thời lượng được làm tròn lên theo block sau khi áp dụng thời gian tối thiểu. Giá của phiên đang chạy được giữ theo cấu hình lúc bắt đầu.</p></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5"><div className="mb-4 flex items-center justify-between"><h3 className="text-sm font-semibold">Xem trước cách tính</h3><Badge tone="neutral">Chưa bao gồm thuế</Badge></div><div className="flex flex-wrap items-end gap-4"><label className="field w-36"><span className="label">Thời gian sử dụng</span><div className="relative"><input className="input !pr-12" type="number" min={0} max={1440} value={sampleMinutes} onChange={e => setSampleMinutes(Math.min(1440, Math.max(0, Number(e.target.value))))} /><span className="absolute right-3 top-3 text-xs text-slate-400">phút</span></div></label><ArrowRight size={19} className="mb-3 text-slate-300" /><div className="pb-1"><div className="text-xs text-slate-500">Tính phí {billedMinutes} phút</div><div className="mt-1 text-2xl font-bold tracking-tight text-emerald-800">{money(sampleCharge)}</div></div></div><p className="mt-4 text-xs text-slate-400">{billedMinutes} phút × {money(draft.hourlyRate || 0)} / 60 phút</p></div>
            {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4"><Button type="button" variant="secondary" disabled={!changed} onClick={() => { setDraft({ ...state.settings }); setError(''); }}>Hoàn tác</Button><Button type="submit" disabled={!changed}><Save size={16} /> Lưu cấu hình</Button></div>
        </form>}
        {tab === 'branches' && <section className="panel overflow-hidden">
          <div className="panel-header"><div><h2 className="panel-title">Các chi nhánh</h2><p className="mt-1 text-xs text-slate-400">Mỗi chi nhánh có bàn/phòng, đơn hàng và hoạt động riêng.</p></div><Button size="sm" onClick={() => { setAddingBranch(true); setBranchError(''); }}><Plus size={16} /> Thêm chi nhánh</Button></div>
          <div className="space-y-3 p-5">{state.branches.map(item => <div key={item.id} className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5 ${item.id === branchId ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200'}`}><div className="flex items-center gap-4"><div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.id === branchId ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}><Store size={21} /></div><div><h3 className="text-sm font-semibold text-slate-800">{item.name}</h3><p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin size={12} />{item.address}</p></div></div>{item.id === branchId ? <Badge tone="green"><Check size={12} /> Đang làm việc</Badge> : <Button variant="secondary" size="sm" onClick={() => { setBranchId(item.id); notify(`Đã chuyển sang ${item.name}.`); }}>Chuyển chi nhánh<ArrowRight size={14} /></Button>}</div>)}</div>
        </section>}
        <section className="panel flex flex-wrap items-center justify-between gap-4 p-5"><div><h3 className="text-sm font-semibold text-slate-700">Dữ liệu trải nghiệm</h3><p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">Khôi phục danh mục, đơn hàng và cấu hình về dữ liệu mẫu ban đầu. Các thay đổi đã lưu trên trình duyệt này sẽ bị xóa.</p></div><Button variant="secondary" size="sm" onClick={() => { setResetOpen(true); setResetText(''); }}><RotateCcw size={14} /> Đặt lại dữ liệu mẫu</Button></section>
      </div>
    </div>
    {addingBranch && <Modal title="Thêm chi nhánh mới" description="Tạo không gian vận hành riêng cho một địa điểm kinh doanh." onClose={() => setAddingBranch(false)}><form className="stack" onSubmit={addBranch}><label className="field"><span className="label">Tên chi nhánh *</span><input className="input" autoFocus required maxLength={80} placeholder="Ví dụ: Chi nhánh Thảo Điền" value={newBranch.name} onChange={e => setNewBranch({ ...newBranch, name: e.target.value })} /></label><label className="field"><span className="label">Địa chỉ *</span><textarea className="textarea" required maxLength={250} rows={3} placeholder="Số nhà, tên đường, phường, thành phố" value={newBranch.address} onChange={e => setNewBranch({ ...newBranch, address: e.target.value })} /></label>{branchError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{branchError}</p>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><Button variant="secondary" type="button" onClick={() => setAddingBranch(false)}>Hủy</Button><Button type="submit"><Plus size={16} /> Tạo chi nhánh</Button></div></form></Modal>}
    {resetOpen && <Modal title="Đặt lại dữ liệu trải nghiệm?" description="Thao tác này xóa các thay đổi trong bản demo tại trình duyệt hiện tại và khôi phục bộ dữ liệu mẫu." onClose={() => setResetOpen(false)}><div className="stack"><label className="field"><span className="label">Nhập <strong>ĐẶT LẠI</strong> để xác nhận</span><input className="input" autoFocus value={resetText} onChange={e => setResetText(e.target.value)} placeholder="ĐẶT LẠI" /></label><div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><Button variant="secondary" onClick={() => setResetOpen(false)}>Giữ dữ liệu</Button><Button variant="danger" disabled={resetText.trim() !== 'ĐẶT LẠI'} onClick={() => { actions.resetDemo(); setResetOpen(false); }}><RotateCcw size={16} /> Đặt lại</Button></div></div></Modal>}
  </div>;
}

export default SettingsPage;
