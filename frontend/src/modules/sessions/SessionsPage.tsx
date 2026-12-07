import { useEffect, useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/modules/auth/AuthContext';
import { getAllowedResourceType, listResources, type OperationalResourceDto } from '@/modules/resources/resourcesApi';
import { getProfile, listTimePricingPolicies, type TimePricingPolicy } from '@/shared/api/managementApi';
import { Button, EmptyState, Modal, PageHeader } from '@/shared/components/ui';
import { cancelSession, endSession, listSessions, parsePricingSnapshot, startSession, transferSession, type SessionDto } from './sessionsApi';

const statusLabel = { ACTIVE: 'Đang sử dụng', COMPLETED: 'Đã kết thúc', CANCELLED: 'Đã hủy' } as const;
const SESSION_GROUPS = [
  { title: 'Đang sử dụng', active: true },
  { title: 'Đã kết thúc', active: false },
];

function resolveSessionEndMs(item: SessionDto, now: number) {
  if (item.status === 'ACTIVE') return now;
  return item.endTime ? new Date(item.endTime).getTime() : null;
}

function formatSessionDuration(item: SessionDto, now: number) {
  const end = resolveSessionEndMs(item, now);
  if (end === null) return `${item.durationMinutes ?? 0} phút`;
  const seconds = Math.max(0, Math.floor((end - new Date(item.startTime).getTime()) / 1000));
  const hours = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor(seconds % 3600 / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${secs}`;
}

function formatUnitDuration(unitMinutes: number) {
  return unitMinutes === 60 ? 'giờ' : `${unitMinutes} phút`;
}

function formatPolicyOption(policy: TimePricingPolicy) {
  return `${policy.name} · ${policy.ratePerUnit.toLocaleString('vi-VN')} đ / ${formatUnitDuration(policy.unitDurationMinutes)}`;
}

function resolveResourceName(resourceId: string, resources: OperationalResourceDto[] | undefined) {
  return resources?.find(resource => resource.id === resourceId)?.name ?? 'Bàn / phòng';
}

function SessionListPanel({
  sessions,
  isPending,
  isError,
  isSuccess,
  isFetching,
  errorMessage,
  resources,
  selectedId,
  now,
  onRefresh,
  onSelect,
}: Readonly<{
  sessions: SessionDto[] | undefined;
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  isFetching: boolean;
  errorMessage: string | undefined;
  resources: OperationalResourceDto[] | undefined;
  selectedId: string;
  now: number;
  onRefresh: () => void;
  onSelect: (id: string) => void;
}>) {
  let content: React.ReactNode = null;
  if (isPending) {
    content = <output className="block p-5">Đang tải phiên...</output>;
  } else if (isError) {
    content = <div role="alert" className="p-5">Không tải được phiên: {errorMessage} <Button variant="secondary" onClick={onRefresh}>Thử lại</Button></div>;
  } else if (isSuccess && sessions) {
    content = sessions.length === 0
      ? <EmptyState title="Chưa có phiên" description="Mở phiên khi khách bắt đầu sử dụng." />
      : <div className="order-list">{SESSION_GROUPS.map(group => {
          const items = sessions.filter(item => (item.status === 'ACTIVE') === group.active);
          if (items.length === 0) return null;
          return <section key={group.title} aria-label={group.title}>
            <h3 className="order-list-group-title">{group.title} <span>{items.length}</span></h3>
            {items.map(item => <button className={`order-list-row ${item.id === selectedId ? 'is-selected' : ''}`} aria-pressed={item.id === selectedId} type="button" key={item.id} onClick={() => onSelect(item.id)}>
              <span><strong>{resolveResourceName(item.resourceId, resources)}</strong><small>{new Date(item.startTime).toLocaleString('vi-VN')}</small></span>
              <span className="order-list-meta"><strong>{statusLabel[item.status]}</strong><small>{formatSessionDuration(item, now)}</small></span>
            </button>)}
          </section>;
        })}</div>;
  }
  return <section className="panel">
    <div className="panel-header"><h2 className="panel-title">Danh sách phiên</h2><Button variant="secondary" size="sm" onClick={onRefresh} disabled={isFetching}>Làm mới</Button></div>
    {content}
  </section>;
}

function SessionDetailPanel({
  selected,
  sessionsSuccess,
  resources,
  noun,
  canCancel,
  now,
  onViewOrder,
  onOpenTransfer,
  onConfirm,
}: Readonly<{
  selected: SessionDto | undefined;
  sessionsSuccess: boolean;
  resources: OperationalResourceDto[] | undefined;
  noun: string;
  canCancel: boolean;
  now: number;
  onViewOrder: (orderId: string) => void;
  onOpenTransfer: () => void;
  onConfirm: (kind: 'end' | 'cancel') => void;
}>) {
  if (!selected || !sessionsSuccess) {
    return <section className="panel order-detail"><EmptyState title="Chọn phiên" description="Chọn một phiên để xem chi tiết." /></section>;
  }
  const selectedPrice = parsePricingSnapshot(selected.pricingSnapshot);
  const priceLabel = selectedPrice?.name ?? 'Giá phiên';
  const active = selected.status === 'ACTIVE';

  return <section className="panel order-detail">
    <div className="panel-header"><div><h2 className="panel-title">{resolveResourceName(selected.resourceId, resources)}</h2><p className="muted">{statusLabel[selected.status]} · Bắt đầu {new Date(selected.startTime).toLocaleString('vi-VN')}</p></div></div>
    <div className="order-total"><span>Thời gian sử dụng</span><strong>{formatSessionDuration(selected, now)}</strong></div>
    {selectedPrice && <div className="order-total"><span>Bảng giá · {priceLabel}</span><strong>{Number(selectedPrice.ratePerUnit).toLocaleString('vi-VN')} đ / {formatUnitDuration(selectedPrice.unitMinutes)}</strong></div>}
    {active
      ? <p className="order-hint">Thời gian hiển thị chỉ để theo dõi. Tiền giờ được máy chủ tính khi kết thúc phiên.</p>
      : <div className="order-total"><span>Tiền giờ</span><strong>{Number(selected.timeCharge ?? 0).toLocaleString('vi-VN')} đ</strong></div>}
    <div className="order-settlement">
      <Button variant="secondary" onClick={() => onViewOrder(selected.orderId)}>Xem đơn và gọi món</Button>
      {active && <Button variant="secondary" onClick={onOpenTransfer}>Chuyển {noun}</Button>}
      {active && <Button onClick={() => onConfirm('end')}>Kết thúc phiên</Button>}
      {active && canCancel && <Button variant="danger" onClick={() => onConfirm('cancel')}>Hủy phiên</Button>}
    </div>
  </section>;
}

function StartSessionModal({
  noun,
  resourceId,
  policyId,
  available,
  resourcesSuccess,
  resourcesError,
  resourcesErrorMessage,
  policies,
  policiesSuccess,
  policiesFetching,
  policiesError,
  policiesErrorMessage,
  isPending,
  isError,
  errorMessage,
  onResourceChange,
  onPolicyChange,
  onRefetchPolicies,
  onRefetchResources,
  onClose,
  onSubmit,
}: Readonly<{
  noun: string;
  resourceId: string;
  policyId: string;
  available: OperationalResourceDto[];
  resourcesSuccess: boolean;
  resourcesError: boolean;
  resourcesErrorMessage: string | undefined;
  policies: TimePricingPolicy[] | undefined;
  policiesSuccess: boolean;
  policiesFetching: boolean;
  policiesError: boolean;
  policiesErrorMessage: string | undefined;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  onResourceChange: (value: string) => void;
  onPolicyChange: (value: string) => void;
  onRefetchPolicies: () => void;
  onRefetchResources: () => void;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}>) {
  const activePolicies = policies?.filter(policy => policy.active) ?? [];
  const validResource = Boolean(resourceId && available.some(item => item.id === resourceId));
  const invalidResource = Boolean(resourceId && resourcesSuccess && !validResource);
  const canSubmit = validResource && Boolean(policyId) && policiesSuccess && !policiesFetching && !isPending;
  const policyPlaceholder = policiesFetching ? 'Đang tải bảng giá…' : 'Chọn bảng giá';

  return <Modal title="Mở phiên sử dụng" closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
    <form className="stack" onSubmit={onSubmit}>
      <label className="field"><span className="label">Chọn {noun} đang sẵn sàng</span><select className="select" required value={resourceId} disabled={!resourcesSuccess || isPending} onChange={event => onResourceChange(event.target.value)}><option value="">Chọn {noun}</option>{available.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label>
      <label className="field"><span className="label">Bảng giá áp dụng *</span><select className="select" required value={policyId} disabled={!policiesSuccess || policiesFetching || isPending} onChange={event => onPolicyChange(event.target.value)}><option value="">{policyPlaceholder}</option>{activePolicies.map(policy => <option key={policy.id} value={policy.id}>{formatPolicyOption(policy)}</option>)}</select></label>
      {policiesError && <p role="alert">Không tải được bảng giá: {policiesErrorMessage} <Button variant="secondary" size="sm" onClick={onRefetchPolicies}>Thử lại</Button></p>}
      {policiesSuccess && activePolicies.length === 0 && <p>Chưa có bảng giá hoạt động. Hãy liên hệ chủ doanh nghiệp để thêm bảng giá.</p>}
      {resourcesError && <p role="alert">Không tải được danh sách: {resourcesErrorMessage} <Button variant="secondary" size="sm" onClick={onRefetchResources}>Thử lại</Button></p>}
      {isError && <p role="alert">Chưa xác nhận được phiên: {errorMessage}. Kiểm tra danh sách trước khi thử lại.</p>}
      {invalidResource && <p role="alert">Bàn/phòng đã chọn không còn sẵn sàng. Hãy chọn lại.</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={isPending} onClick={onClose}>Quay lại</Button><Button type="submit" disabled={!canSubmit}>Mở phiên</Button></div>
    </form>
  </Modal>;
}

function ConfirmSessionModal({
  kind,
  isPending,
  isError,
  errorMessage,
  onClose,
  onConfirm,
}: Readonly<{
  kind: 'end' | 'cancel';
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  onClose: () => void;
  onConfirm: () => void;
}>) {
  const isCancel = kind === 'cancel';
  return <Modal title={isCancel ? 'Hủy phiên' : 'Kết thúc phiên'} closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
    <div className="stack">
      <p>{isCancel ? 'Chỉ hủy được phiên khi đơn chưa có món; bàn/phòng sẽ được trả trống.' : 'Máy chủ sẽ chốt thời gian, tính tiền giờ và chuyển đơn sang chờ thanh toán.'}</p>
      {isError && <p role="alert">Chưa xác nhận được kết quả: {errorMessage}. Kiểm tra lại trạng thái phiên.</p>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={isPending} onClick={onClose}>Quay lại</Button>
        <Button variant={isCancel ? 'danger' : 'primary'} disabled={isPending} onClick={onConfirm}>Xác nhận</Button>
      </div>
    </div>
  </Modal>;
}

function TransferSessionModal({
  noun,
  selected,
  resources,
  resourcesSuccess,
  availableForTransfer,
  targetResourceId,
  transferPolicyId,
  policies,
  policiesSuccess,
  policiesFetching,
  isPending,
  isError,
  errorMessage,
  onTargetChange,
  onPolicyChange,
  onClose,
  onSubmit,
}: Readonly<{
  noun: string;
  selected: SessionDto;
  resources: OperationalResourceDto[] | undefined;
  resourcesSuccess: boolean;
  availableForTransfer: OperationalResourceDto[];
  targetResourceId: string;
  transferPolicyId: string;
  policies: TimePricingPolicy[] | undefined;
  policiesSuccess: boolean;
  policiesFetching: boolean;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  onTargetChange: (nextId: string) => void;
  onPolicyChange: (policyId: string) => void;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}>) {
  const activePolicies = policies?.filter(policy => policy.active) ?? [];
  const validTarget = Boolean(targetResourceId && availableForTransfer.some(item => item.id === targetResourceId));
  const canSubmit = validTarget && Boolean(transferPolicyId) && policiesSuccess && !policiesFetching && !isPending;
  const policyPlaceholder = policiesFetching ? 'Đang tải bảng giá…' : 'Chọn bảng giá';

  return <Modal title={`Chuyển sang ${noun} khác`} description="Chốt tiền giờ chặng hiện tại và mở tiếp phiên mới trên cùng hóa đơn." closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
    <form className="stack" onSubmit={onSubmit}>
      <p className="muted text-sm">Đang chuyển từ: <strong>{resolveResourceName(selected.resourceId, resources)}</strong></p>
      <label className="field"><span className="label">Chọn {noun} đích đang trống *</span><select className="select" required value={targetResourceId} disabled={!resourcesSuccess || isPending} onChange={event => onTargetChange(event.target.value)}><option value="">Chọn {noun} đích</option>{availableForTransfer.map(item => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label>
      <label className="field"><span className="label">Bảng giá áp dụng từ lúc chuyển *</span><select className="select" required value={transferPolicyId} disabled={!policiesSuccess || policiesFetching || isPending} onChange={event => onPolicyChange(event.target.value)}><option value="">{policyPlaceholder}</option>{activePolicies.map(policy => <option key={policy.id} value={policy.id}>{formatPolicyOption(policy)}</option>)}</select></label>
      <p className="order-hint">Tiền giờ đã chơi ở {noun} cũ sẽ được chốt tại thời điểm chuyển và cộng dồn vào hóa đơn hiện tại để thanh toán chung 1 bill.</p>
      {availableForTransfer.length === 0 && resourcesSuccess && <p role="alert">Hiện chưa có {noun} trống khác để chuyển.</p>}
      {isError && <p role="alert">Không thể chuyển {noun}: {errorMessage}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={isPending} onClick={onClose}>Quay lại</Button><Button type="submit" disabled={!canSubmit}>{isPending ? 'Đang chuyển…' : `Xác nhận chuyển ${noun}`}</Button></div>
    </form>
  </Modal>;
}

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
  const [transferring, setTransferring] = useState(searchParams.get('transfer') === '1');
  const [targetResourceId, setTargetResourceId] = useState('');
  const [transferPolicyId, setTransferPolicyId] = useState('');
  const [confirm, setConfirm] = useState<'end' | 'cancel' | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const selected = sessions.data?.find(item => item.id === selectedId);
  const noun = industry.data === 'ROOM_KARAOKE' ? 'phòng' : 'bàn';
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['sessions', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['order-session', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['order-sessions', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['resources', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['resource-operational-view', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['orders', tenantId, branchId] }),
      client.invalidateQueries({ queryKey: ['dashboard', tenantId, branchId] }),
    ]);
  };
  const start = useMutation({
    mutationFn: () => startSession({ branchId, resourceId, pricingPolicyId: policyId }),
    onSuccess: async value => { setCreating(false); setResourceId(''); setPolicyId(''); setSelectedId(value.id); await refresh(); },
    onError: () => { void refresh(); },
  });
  const transfer = useMutation({
    mutationFn: () => transferSession(selected!.id, { targetResourceId, pricingPolicyId: transferPolicyId || undefined }),
    onSuccess: async nextSession => { setTransferring(false); setTargetResourceId(''); setTransferPolicyId(''); setSelectedId(nextSession.id); await refresh(); },
    onError: () => { void refresh(); },
  });
  const change = useMutation({
    mutationFn: (kind: 'end' | 'cancel') => kind === 'end' ? endSession(selected!.id) : cancelSession(selected!.id),
    onSuccess: async () => { setConfirm(null); await refresh(); },
    onError: () => { void refresh(); },
  });
  const available = resources.data?.filter(item => item.resourceType === industry.data && item.status === 'AVAILABLE') ?? [];
  const availableForTransfer = available.filter(item => item.id !== selected?.resourceId);

  function submitStart(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const valid = Boolean(resourceId && available.some(item => item.id === resourceId) && policyId && policies.data?.some(policy => policy.id === policyId && policy.active));
    if (valid && !start.isPending) start.mutate();
  }
  function submitTransfer(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const valid = Boolean(selected && targetResourceId && availableForTransfer.some(item => item.id === targetResourceId) && transferPolicyId && policies.data?.some(policy => policy.id === transferPolicyId && policy.active));
    if (valid && !transfer.isPending) transfer.mutate();
  }
  function openTransfer() {
    if (!selected) return;
    transfer.reset();
    setTargetResourceId('');
    setTransferPolicyId(selected.pricingPolicyId ?? '');
    void policies.refetch();
    void resources.refetch();
    setTransferring(true);
  }
  function handleTargetChange(nextId: string) {
    setTargetResourceId(nextId);
    const target = availableForTransfer.find(item => item.id === nextId);
    if (target?.pricingPolicyId) setTransferPolicyId(target.pricingPolicyId);
    else if (!transferPolicyId && selected?.pricingPolicyId) setTransferPolicyId(selected.pricingPolicyId);
  }

  if (industry.isSuccess && !entertainment) return <EmptyState title="Không sử dụng phiên tính giờ" description="Doanh nghiệp F&B quản lý hoạt động tại Bán hàng và đơn hàng." />;
  return <div className="stack">
    <PageHeader title="Phiên sử dụng" description="Theo dõi phiên của chi nhánh đang chọn." actions={entertainment ? <Button onClick={() => { start.reset(); setResourceId(''); setPolicyId(''); void policies.refetch(); setCreating(true); }}>+ Mở phiên</Button> : undefined} />
    {industry.isError && <div role="alert" className="panel p-5">Không xác định được ngành: {industry.error.message} <Button variant="secondary" onClick={() => void industry.refetch()}>Thử lại</Button></div>}
    {industry.isSuccess && !entertainment && <p className="panel p-5">Ngành này không sử dụng phiên tính giờ.</p>}
    <div className="order-workspace">
      <SessionListPanel
        sessions={sessions.data}
        isPending={sessions.isPending}
        isError={sessions.isError}
        isSuccess={sessions.isSuccess}
        isFetching={sessions.isFetching}
        errorMessage={sessions.error?.message}
        resources={resources.data}
        selectedId={selectedId}
        now={now}
        onRefresh={() => void sessions.refetch()}
        onSelect={id => { change.reset(); setSelectedId(id); }}
      />
      <SessionDetailPanel
        selected={selected}
        sessionsSuccess={sessions.isSuccess}
        resources={resources.data}
        noun={noun}
        canCancel={canCancel}
        now={now}
        onViewOrder={orderId => navigate(`/orders?order=${orderId}`)}
        onOpenTransfer={openTransfer}
        onConfirm={kind => { change.reset(); setConfirm(kind); }}
      />
    </div>
    {creating && <StartSessionModal
      noun={noun}
      resourceId={resourceId}
      policyId={policyId}
      available={available}
      resourcesSuccess={resources.isSuccess}
      resourcesError={resources.isError}
      resourcesErrorMessage={resources.error?.message}
      policies={policies.data}
      policiesSuccess={policies.isSuccess}
      policiesFetching={policies.isFetching}
      policiesError={policies.isError}
      policiesErrorMessage={policies.error?.message}
      isPending={start.isPending}
      isError={start.isError}
      errorMessage={start.error?.message}
      onResourceChange={setResourceId}
      onPolicyChange={setPolicyId}
      onRefetchPolicies={() => void policies.refetch()}
      onRefetchResources={() => void resources.refetch()}
      onClose={() => setCreating(false)}
      onSubmit={submitStart}
    />}
    {confirm && selected && <ConfirmSessionModal
      kind={confirm}
      isPending={change.isPending}
      isError={change.isError}
      errorMessage={change.error?.message}
      onClose={() => setConfirm(null)}
      onConfirm={() => change.mutate(confirm)}
    />}
    {transferring && selected?.status === 'ACTIVE' && <TransferSessionModal
      noun={noun}
      selected={selected}
      resources={resources.data}
      resourcesSuccess={resources.isSuccess}
      availableForTransfer={availableForTransfer}
      targetResourceId={targetResourceId}
      transferPolicyId={transferPolicyId}
      policies={policies.data}
      policiesSuccess={policies.isSuccess}
      policiesFetching={policies.isFetching}
      isPending={transfer.isPending}
      isError={transfer.isError}
      errorMessage={transfer.error?.message}
      onTargetChange={handleTargetChange}
      onPolicyChange={setTransferPolicyId}
      onClose={() => setTransferring(false)}
      onSubmit={submitTransfer}
    />}
  </div>;
}

export default SessionsPage;
