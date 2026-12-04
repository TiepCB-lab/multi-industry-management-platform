import { useState } from 'react';
import type { FormEvent } from 'react';
import { Check, ChevronRight, Crown, Mail, Pencil, Plus, ShieldCheck, UserCheck, Users, Wallet, Store, UserRound } from 'lucide-react';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput, StatCard } from '@/shared/components/ui';
import { useWorkspace } from '@/shared/store/workspace';
import type { Member } from '@/shared/store/workspace';

const roles = {
  OWNER: { label: 'Chủ doanh nghiệp', description: 'Quản lý doanh nghiệp, chi nhánh và cấu hình.', icon: Crown, color: '#8b7046' },
  MANAGER: { label: 'Quản lý chi nhánh', description: 'Điều hành chi nhánh và theo dõi báo cáo.', icon: ShieldCheck, color: '#477e9c' },
  CASHIER: { label: 'Thu ngân', description: 'Tạo đơn hàng và thực hiện thanh toán.', icon: Wallet, color: '#468b77' },
  STAFF: { label: 'Nhân viên', description: 'Phục vụ, nhận món và quản lý bàn/phòng.', icon: UserRound, color: '#bf8c4e' },
};
const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map(word => word[0]).join('').toUpperCase();
const isEmail = (value: string) => {
  const at = value.indexOf('@');
  const dot = value.lastIndexOf('.');
  return at > 0 && at === value.lastIndexOf('@') && dot > at + 1 && dot < value.length - 1 && !/\s/.test(value);
};

export function TeamPage() {
  const { state, branchId, branch, actions } = useWorkspace();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<Member | null>(null);
  const [error, setError] = useState('');
  const members = state.members.filter(member => member.branchIds.includes(branchId));
  const visible = members.filter(member => (filter === 'all' || member.active === (filter === 'active')) && `${member.name} ${member.email} ${roles[member.role].label}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')));

  function edit(member: Member) { setEditing({ ...member, branchIds: [...member.branchIds] }); setError(''); }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() || !isEmail(editing.email.trim())) { setError('Vui lòng nhập họ tên và một địa chỉ email hợp lệ.'); return; }
    if (!editing.branchIds.length) { setError('Chọn ít nhất một chi nhánh làm việc.'); return; }
    if (state.members.some(member => member.id !== editing.id && member.email.toLowerCase() === editing.email.trim().toLowerCase())) { setError('Email này đã có trong danh sách nhân sự.'); return; }
    if (!state.members.some(member => member.id !== editing.id && member.role === 'OWNER' && member.active) && !(editing.role === 'OWNER' && editing.active)) { setError('Cần giữ ít nhất một chủ doanh nghiệp đang hoạt động.'); return; }
    actions.saveMember({ ...editing, name: editing.name.trim(), email: editing.email.trim().toLowerCase() });
    setEditing(null);
  }

  return <div className="stack">
    <PageHeader eyebrow="QUẢN TRỊ DOANH NGHIỆP" title="Đội ngũ của bạn" description={`Quản lý nhân sự và phạm vi làm việc tại ${branch.name}.`} actions={<Button onClick={() => edit({ id: crypto.randomUUID(), name: '', email: '', role: 'STAFF', branchIds: [branchId], active: true })}><Plus size={17} /> Thêm nhân sự</Button>} />
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <StatCard label="Nhân sự chi nhánh" value={String(members.length)} detail="Đã được phân công làm việc" icon={Users} />
      <StatCard label="Đang hoạt động" value={String(members.filter(m => m.active).length)} detail="Hồ sơ đang được sử dụng" icon={UserCheck} tone="green" />
      <StatCard label="Vai trò" value="4" detail="Phân chia theo công việc thực tế" icon={ShieldCheck} />
    </div>
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="panel-title">Danh sách nhân sự</h2><p className="mt-1 text-xs text-slate-400">Thông tin hồ sơ được lưu trong không gian trải nghiệm.</p></div><SearchInput value={search} onChange={setSearch} placeholder="Tìm tên, email hoặc vai trò..." /></div>
      <div className="flex flex-wrap gap-2 px-5 py-4">{[['all', 'Tất cả'], ['active', 'Đang hoạt động'], ['inactive', 'Tạm ngưng']].map(([key, label]) => <button key={key} className={`filter-button ${filter === key ? 'active' : ''}`} onClick={() => setFilter(key)}>{label}</button>)}</div>
      {visible.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Thành viên</th><th>Vai trò</th><th>Chi nhánh</th><th>Trạng thái</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>{visible.map(member => { const role = roles[member.role]; return <tr key={member.id}>
        <td><div className="flex items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ color: role.color, background: `${role.color}15` }}>{initials(member.name)}</span><div><div className="cell-main">{member.name}</div><div className="cell-sub">{member.email}</div></div></div></td>
        <td><div className="flex items-center gap-2"><role.icon size={15} style={{ color: role.color }} /><span>{role.label}</span></div></td><td><div className="text-sm">{member.branchIds.length > 1 ? `${member.branchIds.length} chi nhánh` : branch.name}</div><div className="cell-sub">{member.branchIds.length > 1 ? 'Làm việc liên chi nhánh' : 'Chi nhánh hiện tại'}</div></td><td><Badge tone={member.active ? 'green' : 'neutral'}>{member.active ? 'Đang hoạt động' : 'Tạm ngưng'}</Badge></td><td><button className="icon-button" aria-label={`Chỉnh sửa ${member.name}`} onClick={() => edit(member)}><Pencil size={16} /></button></td>
      </tr>; })}</tbody></table></div> : <EmptyState title="Chưa có nhân sự phù hợp" description="Thay đổi bộ lọc hoặc thêm nhân sự vào chi nhánh hiện tại." action={<Button variant="secondary" onClick={() => { setSearch(''); setFilter('all'); }}>Xóa bộ lọc</Button>} />}
      <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">{visible.length} thành viên · {branch.name}</div>
    </section>
    <section><div className="mb-4 flex items-center gap-2"><ShieldCheck size={18} className="text-slate-500" /><h2 className="section-heading">Phạm vi vai trò dự kiến</h2></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Object.entries(roles).map(([key, role]) => <div className="panel p-5" key={key}><div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl" style={{ color: role.color, background: `${role.color}15` }}><role.icon size={20} /></div><h3 className="text-sm font-semibold text-slate-800">{role.label}</h3><p className="mt-2 text-xs leading-5 text-slate-500">{role.description}</p></div>)}</div><p className="mt-3 text-xs text-slate-400">Hồ sơ mẫu chưa tạo tài khoản đăng nhập hoặc gửi email mời. Quyền truy cập thực tế sẽ do backend xác thực.</p></section>
    {editing && <Modal title={state.members.some(m => m.id === editing.id) ? 'Chỉnh sửa hồ sơ nhân sự' : 'Thêm nhân sự'} description="Thiết lập thông tin và chi nhánh làm việc cho thành viên." onClose={() => setEditing(null)}>
      <form className="stack" onSubmit={save}>
        <label className="field"><span className="label">Họ và tên *</span><input className="input" required maxLength={80} value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} placeholder="Ví dụ: Nguyễn Minh Anh" /></label>
        <label className="field"><span className="label">Email *</span><div className="relative"><Mail size={16} className="pointer-events-none absolute left-3 top-3 text-slate-400" /><input className="input !pl-10" type="email" required value={editing.email} onChange={e => setEditing({ ...editing, email: e.target.value })} placeholder="nhanvien@example.com" /></div></label>
        <label className="field"><span className="label">Vai trò</span><select className="select" value={editing.role} onChange={e => setEditing({ ...editing, role: e.target.value as Member['role'] })}>{Object.entries(roles).map(([key, role]) => <option key={key} value={key}>{role.label}</option>)}</select><span className="mt-1 text-xs text-slate-500">{roles[editing.role].description}</span></label>
        <fieldset className="field"><legend className="label mb-2">Chi nhánh làm việc *</legend><div className="space-y-2">{state.branches.map(item => <label key={item.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 ${editing.branchIds.includes(item.id) ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'}`}><div className="flex items-center gap-3"><Store size={18} className="text-slate-400" /><div><div className="text-sm font-medium">{item.name}</div><div className="mt-1 text-xs text-slate-400">{item.address}</div></div></div><input className="h-4 w-4 accent-emerald-600" type="checkbox" checked={editing.branchIds.includes(item.id)} onChange={e => setEditing({ ...editing, branchIds: e.target.checked ? [...editing.branchIds, item.id] : editing.branchIds.filter(id => id !== item.id) })} /></label>)}</div></fieldset>
        <label htmlFor="team-member-active" className="flex items-center justify-between rounded-xl bg-slate-50 p-4"><span><span className="block text-sm font-semibold">Hồ sơ đang hoạt động</span><span className="mt-1 block text-xs text-slate-500">Tắt khi thành viên tạm ngưng làm việc.</span></span><input id="team-member-active" type="checkbox" className="h-5 w-5 accent-emerald-600" checked={editing.active} onChange={e => setEditing({ ...editing, active: e.target.checked })} /></label>
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><Button variant="secondary" type="button" onClick={() => setEditing(null)}>Hủy</Button><Button type="submit"><Check size={16} /> Lưu hồ sơ<ChevronRight size={15} /></Button></div>
      </form>
    </Modal>}
  </div>;
}

export default TeamPage;
