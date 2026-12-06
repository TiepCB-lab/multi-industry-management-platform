import { useEffect, useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/modules/auth/AuthContext';
import { getAllowedResourceType, listResources } from '@/modules/resources/resourcesApi';
import { getProfile, listTimePricingPolicies } from '@/shared/api/managementApi';
import { Button, EmptyState, Modal, PageHeader } from '@/shared/components/ui';
import { cancelSession, endSession, listSessions, parsePricingSnapshot, startSession, type SessionDto } from './sessionsApi';

const statusLabel = { ACTIVE: 'Đang sử dụng', COMPLETED: 'Đã kết thúc', CANCELLED: 'Đã hủy' } as const;
export function SessionsPage() {
  const { session } = useAuth();
  const branchId = session?.activeBranchId;
  if (!session || !branchId) return <EmptyState title="Chưa chọn chi nhánh" description="Chọn chi nhánh để xem phiên sử dụng." />;
  return <SessionWorkspace key={`${session.tenantId}:${branchId}`} tenantId={session.tenantId} branchId={branchId} username={session.username} />;
}

function SessionWorkspace({ tenantId, branchId, username }: Readonly<{ tenantId: string; branchId: string; username: string }>) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const industry = useQuery({ queryKey: ['allowed-resource-type', tenantId], queryFn: getAllowedResourceType, retry: false });
  const entertainment = industry.data === 'TABLE_BILLIARDS' || industry.data === 'ROOM_KARAOKE';
  const sessions = useQuery({ queryKey: ['sessions', tenantId, branchId], queryFn: () => listSessions(branchId), retry: false, enabled: entertainment });
  const resources = useQuery({ queryKey: ['resources', tenantId, branchId], queryFn: () => listResources(branchId), retry: false, enabled: entertainment });
  const policies = useQuery({ queryKey: ['time-pricing-policies', tenantId], queryFn: listTimePricingPolicies, retry: false, enabled: entertainment });
  const profile = useQuery({ queryKey: ['profile', tenantId, username], queryFn: getProfile });
  const canCancel = profile.data?.roles?.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  const [selectedId, setSelectedId] = useState(searchParams.get('session') ?? '');
  const [creating, setCreating] = useState(!!searchParams.get('createResource'));
  const [resourceId, setResourceId] = useState(searchParams.get('createResource') ?? '');
  const [policyId, setPolicyId] = useState('');
  const [confirm, setConfirm] = useState<'end' | 'cancel' | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const selected = sessions.data?.find(item => item.id === selectedId);
  const selectedPrice = parsePricingSnapshot(selected?.pricingSnapshot);
  const noun = industry.data === 'ROOM_KARAOKE' ? 'phòng' : 'bàn';
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['sessions', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['order-session', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['resources', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['orders', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['dashboard', tenantId, branchId] }),
    ]);
  };
  const start = useMutation({
    mutationFn: () => startSession({ branchId, resourceId, pricingPolicyId: policyId }),
    onSuccess: async value => { setCreating(false); setResourceId(''); setPolicyId(''); setSelectedId(value.id); await refresh(); },
    onError: () => { void refresh(); },
  });
  const change = useMutation({
    mutationFn: (kind: 'end' | 'cancel') => kind === 'end' ? endSession(selected!.id) : cancelSession(selected!.id),
    onSuccess: async () => { setConfirm(null); await refresh(); },
    onError: () => { void refresh(); },
  });
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resourceId && available.some(item => item.id === resourceId) && policyId && policies.data?.some(policy => policy.id === policyId && policy.active) && !start.isPending) start.mutate();
  }
  function duration(item: SessionDto) {
    const end = item.status === 'ACTIVE' ? now : item.endTime ? new Date(item.endTime).getTime() : null;
    if (end === null) return `${item.durationMinutes ?? 0} phút`;
    const seconds = Math.max(0, Math.floor((end - new Date(item.startTime).getTime()) / 1000));
    return `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }
  const available = resources.data?.filter(item => item.resourceType === industry.data && item.status === 'AVAILABLE') ?? [];
  if (industry.isSuccess && !entertainment) return <EmptyState title="Không sử dụng phiên tính giờ" description="Doanh nghiệp F&B quản lý hoạt động tại Bán hàng và đơn hàng." />;
  return <div className="stack">
    <PageHeader title="Phiên sử dụng" description="Theo dõi phiên của chi nhánh đang chọn." actions={entertainment ? <Button onClick={() => { start.reset(); setResourceId(''); setPolicyId(''); void policies.refetch(); setCreating(true); }}>+ Mở phiên</Button> : undefined} />
    {industry.isError && <div role="alert" className="panel p-5">Không xác định được ngành: {industry.error.message} <Button variant="secondary" onClick={() => void industry.refetch()}>Thử lại</Button></div>}
    {industry.isSuccess && !entertainment && <p className="panel p-5">Ngành này không sử dụng phiên tính giờ.</p>}
    <div className="order-workspace">
      <section className="panel"><div className="panel-header"><h2 className="panel-title">Danh sách phiên</h2><Button variant="secondary" size="sm" onClick={() => void sessions.refetch()} disabled={sessions.isFetching}>Làm mới</Button></div>
        {sessions.isPending && <output className="block p-5">Đang tải phiên...</output>}
        {sessions.isError && <div role="alert" className="p-5">Không tải được phiên: {sessions.error.message} <Button variant="secondary" onClick={() => void sessions.refetch()}>Thử lại</Button></div>}
        {sessions.isSuccess && (sessions.data.length ? <div className="order-list">{[
          { title: 'Đang sử dụng', active: true },
          { title: 'Đã kết thúc', active: false },
        ].map(group => {
          const items = sessions.data.filter(item => (item.status === 'ACTIVE') === group.active);
          return items.length > 0 && <section key={group.title} aria-label={group.title}><h3 className="order-list-group-title">{group.title} <span>{items.length}</span></h3>{items.map(item => <button className={`order-list-row ${item.id === selectedId ? 'is-selected' : ''}`} aria-pressed={item.id === selectedId} type="button" key={item.id} onClick={() => { change.reset(); setSelectedId(item.id); }}><span><strong>{resources.data?.find(resource => resource.id === item.resourceId)?.name ?? 'Bàn / phòng'}</strong><small>{new Date(item.startTime).toLocaleString('vi-VN')}</small></span><span className="order-list-meta"><strong>{statusLabel[item.status]}</strong><small>{duration(item)}</small></span></button>)}</section>;
        })}</div> : <EmptyState title="Chưa có phiên" description="Mở phiên khi khách bắt đầu sử dụng." />)}
      </section>
      <section className="panel order-detail">{!selected || !sessions.isSuccess ? <EmptyState title="Chọn phiên" description="Chọn một phiên để xem chi tiết." /> : <>
        <div className="panel-header"><div><h2 className="panel-title">{resources.data?.find(resource => resource.id === selected.resourceId)?.name ?? 'Bàn / phòng'}</h2><p className="muted">{statusLabel[selected.status]} · Bắt đầu {new Date(selected.startTime).toLocaleString('vi-VN')}</p></div></div>
        <div className="order-total"><span>Thời gian sử dụng</span><strong>{duration(selected)}</strong></div>
        {selectedPrice && <div className="order-total"><span>Bảng giá · {selectedPrice.name ?? 'Giá phiên'}</span><strong>{Number(selectedPrice.ratePerUnit).toLocaleString('vi-VN')} đ / {selectedPrice.unitMinutes === 60 ? 'giờ' : `${selectedPrice.unitMinutes} phút`}</strong></div>}
        {selected.status === 'ACTIVE' ? <p className="order-hint">Thời gian hiển thị chỉ để theo dõi. Tiền giờ được máy chủ tính khi kết thúc phiên.</p> : <div className="order-total"><span>Tiền giờ</span><strong>{Number(selected.timeCharge ?? 0).toLocaleString('vi-VN')} đ</strong></div>}
        <div className="order-settlement"><Button variant="secondary" onClick={() => navigate(`/orders?order=${selected.orderId}`)}>Xem đơn và gọi món</Button>{selected.status === 'ACTIVE' && <Button onClick={() => { change.reset(); setConfirm('end'); }}>Kết thúc phiên</Button>}{selected.status === 'ACTIVE' && canCancel && <Button variant="danger" onClick={() => { change.reset(); setConfirm('cancel'); }}>Hủy phiên</Button>}</div>
      </>}</section>
    </div>
    {creating && <Modal title="Mở phiên sử dụng" closeOnBackdrop={false} onClose={() => { if (!start.isPending) setCreating(false); }}><form className="stack" onSubmit={submit}>
      <label className="field"><span className="label">Chọn {noun} đang sẵn sàng</span><select className="select" required value={resourceId} disabled={!resources.isSuccess || start.isPending} onChange={event => setResourceId(event.target.value)}><option value="">Chọn {noun}</option>{available.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label>
      <label className="field"><span className="label">Bảng giá áp dụng *</span><select className="select" required value={policyId} disabled={!policies.isSuccess || policies.isFetching || start.isPending} onChange={event => setPolicyId(event.target.value)}><option value="">{policies.isFetching ? 'Đang tải bảng giá…' : 'Chọn bảng giá'}</option>{policies.data?.filter(policy => policy.active).map(policy => <option key={policy.id} value={policy.id}>{policy.name} · {policy.ratePerUnit.toLocaleString('vi-VN')} đ / {policy.unitDurationMinutes === 60 ? 'giờ' : `${policy.unitDurationMinutes} phút`}</option>)}</select></label>
      {policies.isError && <p role="alert">Không tải được bảng giá: {policies.error.message} <Button variant="secondary" size="sm" onClick={() => void policies.refetch()}>Thử lại</Button></p>}
      {policies.isSuccess && !policies.data.some(policy => policy.active) && <p>Chưa có bảng giá hoạt động. Hãy liên hệ chủ doanh nghiệp để thêm bảng giá.</p>}
      {resources.isError && <p role="alert">Không tải được danh sách: {resources.error.message} <Button variant="secondary" size="sm" onClick={() => void resources.refetch()}>Thử lại</Button></p>}
      {start.isError && <p role="alert">Chưa xác nhận được phiên: {start.error.message}. Kiểm tra danh sách trước khi thử lại.</p>}
      {resourceId && resources.isSuccess && !available.some(item => item.id === resourceId) && <p role="alert">Bàn/phòng đã chọn không còn sẵn sàng. Hãy chọn lại.</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={start.isPending} onClick={() => setCreating(false)}>Quay lại</Button><Button type="submit" disabled={!resourceId || !available.some(item => item.id === resourceId) || !policyId || !policies.isSuccess || policies.isFetching || start.isPending}>Mở phiên</Button></div>
    </form></Modal>}
    {confirm && selected && <Modal title={confirm === 'end' ? 'Kết thúc phiên' : 'Hủy phiên'} closeOnBackdrop={false} onClose={() => { if (!change.isPending) setConfirm(null); }}><div className="stack">
      <p>{confirm === 'end' ? 'Máy chủ sẽ chốt thời gian, tính tiền giờ và chuyển đơn sang chờ thanh toán.' : 'Chỉ hủy được phiên khi đơn chưa có món; bàn/phòng sẽ được trả trống.'}</p>
      {change.isError && <p role="alert">Chưa xác nhận được kết quả: {change.error.message}. Kiểm tra lại trạng thái phiên.</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={change.isPending} onClick={() => setConfirm(null)}>Quay lại</Button><Button variant={confirm === 'cancel' ? 'danger' : 'primary'} disabled={change.isPending} onClick={() => change.mutate(confirm)}>Xác nhận</Button></div>
    </div></Modal>}
  </div>;
}

export default SessionsPage;
