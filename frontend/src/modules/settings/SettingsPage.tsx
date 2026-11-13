import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/modules/auth/AuthContext';
import { activateTemplate, getActiveConfiguration, getPolicies, getProfile, type ConfigurationData } from '@/shared/api/managementApi';
import { Button, Modal, PageHeader } from '@/shared/components/ui';
import { buildTemplate, currentTemplate, hasTemplateChanges, parseConfiguration, type Template, type TemplateChoice } from './template';

const templates: Array<{ id: Template; label: string; detail: string }> = [
  { id: 'FNB', label: 'Nhà hàng & cà phê', detail: 'Bàn ăn và đơn bán hàng.' },
  { id: 'BILLIARDS', label: 'Câu lạc bộ bi-a', detail: 'Bàn bi-a và phiên tính giờ.' },
  { id: 'KARAOKE', label: 'Karaoke', detail: 'Phòng hát và phiên tính giờ.' },
];

export function SettingsPage() {
  const { session } = useAuth();
  const client = useQueryClient();
  const [template, setTemplate] = useState<TemplateChoice>('FNB');
  const [policyId, setPolicyId] = useState('');
  const [message, setMessage] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const owner = profile.data?.roles?.includes('ROLE_BUSINESS_OWNER') ?? false;
  const canView = owner || (profile.data?.roles?.includes('ROLE_BRANCH_MANAGER') ?? false);
  const active = useQuery({ queryKey: ['configuration', session?.tenantId], queryFn: getActiveConfiguration, enabled: canView });
  const policies = useQuery({ queryKey: ['pricing-policies', session?.tenantId], queryFn: getPolicies, enabled: canView });
  let current: ConfigurationData | undefined;
  let invalidConfig = false;
  if (active.data) {
    try { current = parseConfiguration(active.data.schemaData); }
    catch { invalidConfig = true; }
  }
  useEffect(() => {
    if (!active.data) return;
    try {
      const data = parseConfiguration(active.data.schemaData);
      setTemplate(currentTemplate(data));
      setPolicyId(data.resourceTypes.find(resource => resource.supportsSession)?.defaultPricingPolicyId ?? '');
    } catch { /* Invalid configurations are reported in the page. */ }
  }, [active.data]);
  const mutation = useMutation({ mutationFn: (data: ConfigurationData) => activateTemplate(data, active.data?.id ?? null), onSuccess: async () => {
    await client.invalidateQueries({ queryKey: ['configuration', session?.tenantId] });
    setConfirmOpen(false);
    setMessage('Đã kích hoạt cấu hình mới. Các phiên và đơn đang mở giữ quy tắc cũ.');
  } });
  const changed = hasTemplateChanges(template, policyId, current);
  const selected = templates.find(item => item.id === template);
  const needsPolicy = template !== 'FNB' && template !== 'CUSTOM';
  const policyAvailable = !needsPolicy || policies.data?.some(policy => policy.id === policyId);
  const isLoading = active.isPending || policies.isPending;
  const showForm = canView && active.isSuccess && policies.isSuccess;

  return <div className="stack">
    <PageHeader eyebrow="QUẢN TRỊ DOANH NGHIỆP" title="Cấu hình vận hành" description="Chọn mẫu phù hợp cho doanh nghiệp." />
    {profile.isPending && <output className="panel block p-6">Đang kiểm tra quyền…</output>}
    {profile.isError && <div role="alert" className="panel p-6">Không thể kiểm tra quyền: {profile.error.message} <Button variant="secondary" onClick={() => { void profile.refetch(); }}>Thử lại</Button></div>}
    {profile.isSuccess && !canView && <p className="panel p-6">Cấu hình chỉ dành cho chủ doanh nghiệp và quản lý chi nhánh.</p>}
    {canView && isLoading && <output className="panel block p-6">Đang tải cấu hình…</output>}
    {canView && (active.isError || policies.isError) && <div role="alert" className="panel p-6">Không thể tải cấu hình. <Button variant="secondary" onClick={() => { void active.refetch(); void policies.refetch(); }}>Thử lại</Button></div>}
    {showForm && <section className="panel p-6 stack">
      <div><h2 className="panel-title">Mẫu vận hành</h2><p className="muted mt-1">{active.data ? `Phiên bản đang dùng: ${active.data.version}` : 'Doanh nghiệp chưa có cấu hình đang hoạt động.'}</p>
        {active.data?.activatedAt && <p className="muted mt-1">Kích hoạt lúc {new Date(active.data.activatedAt).toLocaleString('vi-VN')}</p>}</div>
      {invalidConfig && <p role="alert" className="text-rose-700">Cấu hình hiện tại có định dạng không hỗ trợ; không thể thay đổi từ màn hình này.</p>}
      {currentTemplate(current) === 'CUSTOM' && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Cấu hình hiện tại có nhiều loại hoặc không khớp một mẫu. Chọn mẫu mới sẽ thay danh sách loại bàn/phòng; hãy xem kỹ trước khi xác nhận.</p>}
      <label className="field"><span className="label">Mẫu kinh doanh</span><select className="select" value={template} disabled={!owner || invalidConfig || mutation.isPending} onChange={event => { setTemplate(event.target.value as TemplateChoice); setMessage(''); mutation.reset(); }}>
        {template === 'CUSTOM' && <option value="CUSTOM" disabled>Cấu hình tùy chỉnh hiện tại</option>}
        {templates.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select><span className="muted">{selected?.detail ?? 'Chọn một mẫu để thay đổi cấu hình.'}</span></label>
      {needsPolicy && <label className="field"><span className="label">Bảng giá thời gian mặc định</span><select className="select" value={policyId} disabled={!owner || invalidConfig || mutation.isPending} onChange={event => { setPolicyId(event.target.value); setMessage(''); mutation.reset(); }}>
        <option value="">Chọn bảng giá</option>{policies.data.map(policy => <option key={policy.id} value={policy.id}>{policy.name}</option>)}
      </select>{policies.data.length === 0 && <span className="text-sm text-amber-700">Chưa có bảng giá thời gian hoạt động.</span>}
      {policyId && !policyAvailable && <span className="text-sm text-amber-700">Bảng giá hiện tại không còn hoạt động; hãy chọn bảng giá khác.</span>}</label>}
      <p className="muted text-sm">Cấu hình áp dụng cho toàn doanh nghiệp. Phiên và đơn đang mở giữ snapshot; bảng giá trên bàn/phòng hiện có không tự thay đổi.</p>
      {!owner && <p className="muted text-sm">Chỉ chủ doanh nghiệp được thay đổi cấu hình.</p>}
      {message && <output className="text-emerald-700">{message}</output>}
      {mutation.isError && !confirmOpen && <p role="alert" className="text-rose-700">{mutation.error.message}</p>}
      {owner && <div><Button disabled={invalidConfig || mutation.isPending || !changed || !policyAvailable} onClick={() => setConfirmOpen(true)}>
        Xem và kích hoạt</Button></div>}
    </section>}
    {confirmOpen && selected && <Modal title="Xác nhận thay đổi cấu hình" description="Vui lòng xem lại phạm vi áp dụng trước khi kích hoạt." onClose={() => { if (!mutation.isPending) setConfirmOpen(false); }}>
      <div className="stack"><p>Mẫu mới: <strong>{selected.label}</strong>.</p>
        {current?.resourceTypes.length ? <p>Loại hiện tại: {current.resourceTypes.map(resource => resource.code).join(', ')}.</p> : <p>Chưa có cấu hình đang hoạt động.</p>}
        <p className="text-sm text-slate-600">Mẫu mới thay danh sách loại bàn/phòng cho giao dịch mới trên toàn doanh nghiệp. Giao dịch đang mở giữ snapshot.</p>
        {mutation.isError && <div role="alert" className="text-rose-700"><p>{mutation.error.message}</p><Button variant="secondary" size="sm" onClick={() => { setConfirmOpen(false); mutation.reset(); void active.refetch(); }}>Tải lại cấu hình</Button></div>}
        <div className="flex justify-end gap-2"><Button variant="secondary" disabled={mutation.isPending} onClick={() => setConfirmOpen(false)}>Quay lại</Button>
          <Button disabled={mutation.isPending} onClick={() => mutation.mutate(buildTemplate(selected.id, policyId, current))}>{mutation.isPending ? 'Đang kích hoạt…' : 'Xác nhận kích hoạt'}</Button></div>
      </div>
    </Modal>}
  </div>;
}
