import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteTimePricingPolicy,
  listTimePricingPolicies,
  saveTimePricingPolicy,
  setTimePricingPolicyStatus,
  type TimePricingInput,
  type TimePricingPolicy,
} from '@/shared/api/managementApi';
import { Badge, Button, Modal } from '@/shared/components/ui';

const blank: TimePricingInput = { name: '', unitDurationMinutes: 60, minimumDurationMinutes: 0, ratePerUnit: 0, roundingMode: 'PRORATED' };
const rounding = { CEILING: 'Làm tròn lên', FLOOR: 'Làm tròn xuống', HALF_UP: 'Làm tròn gần nhất', PRORATED: 'Tính theo thời gian thực' } as const;

function buildPolicyFormValue(policy?: TimePricingPolicy): { id?: string; value: TimePricingInput } {
  if (!policy) return { value: { ...blank } };
  const hourlyRate = policy.unitDurationMinutes === 60 ? policy.ratePerUnit : Number.NaN;
  return { id: policy.id, value: { ...blank, name: policy.name, ratePerUnit: hourlyRate } };
}

function PricingPolicyTable({
  policies,
  owner,
  togglePending,
  onEdit,
  onToggleStatus,
  onDelete,
}: Readonly<{
  policies: TimePricingPolicy[];
  owner: boolean;
  togglePending: boolean;
  onEdit: (policy: TimePricingPolicy) => void;
  onToggleStatus: (policy: TimePricingPolicy) => void;
  onDelete: (policy: TimePricingPolicy) => void;
}>) {
  if (policies.length === 0) return <p className="muted">Chưa có bảng giá.</p>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Tên</th>
            <th className="text-right">Giá</th>
            <th>Cách tính</th>
            <th>Trạng thái</th>
            {owner && <th className="text-right">Thao tác</th>}
          </tr>
        </thead>
        <tbody>
          {policies.map((policy) => {
            const unitLabel = policy.unitDurationMinutes === 60 ? 'giờ' : `${policy.unitDurationMinutes} phút`;
            const isLegacy = policy.roundingMode !== 'PRORATED' || policy.minimumDurationMinutes !== 0;
            return (
              <tr key={policy.id}>
                <td>{policy.name}</td>
                <td className="text-right">{policy.ratePerUnit.toLocaleString('vi-VN')} đ / {unitLabel}</td>
                <td>
                  {rounding[policy.roundingMode]}
                  {isLegacy && <span className="block muted">Bảng giá cũ · tối thiểu {policy.minimumDurationMinutes} phút</span>}
                </td>
                <td><Badge tone={policy.active ? 'green' : 'neutral'}>{policy.active ? 'Đang hoạt động' : 'Ngừng hoạt động'}</Badge></td>
                {owner && (
                  <td className="text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => onEdit(policy)}>Sửa</Button>
                      <Button variant="secondary" size="sm" disabled={togglePending} onClick={() => onToggleStatus(policy)}>
                        {policy.active ? 'Ngừng dùng' : 'Kích hoạt'}
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => onDelete(policy)}>Xóa</Button>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PricingPolicyEditModal({
  editing,
  isPending,
  isError,
  errorMessage,
  onChange,
  onClose,
  onSubmit,
}: Readonly<{
  editing: { id?: string; value: TimePricingInput };
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  onChange: (next: { id?: string; value: TimePricingInput }) => void;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}>) {
  return (
    <Modal title={editing.id ? 'Sửa bảng giá' : 'Thêm bảng giá'} closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field">
          <span className="label">Tên bảng giá *</span>
          <input className="input" required maxLength={100} value={editing.value.name} onChange={e => onChange({ ...editing, value: { ...editing.value, name: e.target.value } })} />
        </label>
        <label className="field">
          <span className="label">Giá một giờ (đồng) *</span>
          <input className="input" type="number" min="0" max="9999999999999.99" step="0.01" required value={Number.isFinite(editing.value.ratePerUnit) ? editing.value.ratePerUnit : ''} onChange={e => onChange({ ...editing, value: { ...editing.value, ratePerUnit: e.target.valueAsNumber } })} />
        </label>
        <p className="muted">Tiền giờ được tính theo thời gian sử dụng thực tế. Ví dụ: 60.000 đ/giờ, dùng 30 phút tính 30.000 đ.</p>
        {editing.id && <p className="muted">Lưu bảng giá này sẽ áp dụng cách tính theo thời gian thực cho phiên mở sau. Phiên đang mở vẫn giữ giá và cách tính lúc bắt đầu.</p>}
        {isError && <p role="alert" className="text-rose-700 m-0">{errorMessage}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={isPending}>{isPending ? 'Đang lưu…' : 'Lưu bảng giá'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function PricingPolicyDeleteModal({
  policy,
  removePending,
  togglePending,
  removeError,
  removeErrorMessage,
  onClose,
  onDeactivate,
  onDelete,
}: Readonly<{
  policy: TimePricingPolicy;
  removePending: boolean;
  togglePending: boolean;
  removeError: boolean;
  removeErrorMessage: string | undefined;
  onClose: () => void;
  onDeactivate: () => void;
  onDelete: () => void;
}>) {
  const busy = removePending || togglePending;
  return (
    <Modal title="Xóa bảng giá" description="Chỉ xóa vĩnh viễn được bảng giá chưa từng gắn bàn/phòng hoặc mở phiên." closeOnBackdrop={false} onClose={() => { if (!busy) onClose(); }}>
      <div className="stack">
        <p className="m-0">Bạn có chắc muốn xóa bảng giá <strong>{policy.name}</strong>?</p>
        {removeError && <p role="alert" className="text-rose-700 m-0">{removeErrorMessage}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
          {removeError && policy.active && (
            <Button variant="secondary" disabled={togglePending} onClick={onDeactivate}>
              {togglePending ? 'Đang xử lý…' : 'Ngừng dùng thay thế'}
            </Button>
          )}
          <Button variant="danger" disabled={busy} onClick={onDelete}>
            {removePending ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function PricingPoliciesPanel({ tenantId, owner }: Readonly<{ tenantId: string; owner: boolean }>) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['time-pricing-policies', tenantId], queryFn: listTimePricingPolicies });
  const [editing, setEditing] = useState<{ id?: string; value: TimePricingInput } | null>(null);
  const [deleting, setDeleting] = useState<TimePricingPolicy | null>(null);
  const [actionError, setActionError] = useState('');

  const invalidatePolicies = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['time-pricing-policies', tenantId] }),
      client.invalidateQueries({ queryKey: ['pricing-policies', tenantId] }),
    ]);
  };

  const save = useMutation({
    mutationFn: ({ id, value }: { id?: string; value: TimePricingInput }) => saveTimePricingPolicy(value, id),
    onSuccess: async () => {
      await invalidatePolicies();
      setEditing(null);
    },
  });

  const toggleStatus = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => setTimePricingPolicyStatus(id, active),
    onSuccess: async () => {
      setActionError('');
      setDeleting(null);
      await invalidatePolicies();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái bảng giá.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteTimePricingPolicy(id),
    onSuccess: async () => {
      setActionError('');
      setDeleting(null);
      await invalidatePolicies();
    },
  });

  function open(policy?: TimePricingPolicy) {
    save.reset();
    setEditing(buildPolicyFormValue(policy));
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editing && !save.isPending) save.mutate(editing);
  }

  const sortedPolicies = query.data
    ? [...query.data].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'vi'))
    : [];

  return (
    <section className="panel p-6 stack">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div>
          <h2 className="panel-title">Bảng giá thời gian</h2>
          <p className="muted">Áp dụng cho bàn bi-a và phòng karaoke. Phiên đang mở giữ giá lúc bắt đầu.</p>
        </div>
        {owner && <Button onClick={() => open()}>Thêm bảng giá</Button>}
      </div>
      {actionError && <p role="alert" className="text-rose-700 m-0">{actionError}</p>}
      {query.isPending && <p className="muted">Đang tải bảng giá…</p>}
      {query.isError && <p role="alert">Không tải được bảng giá: {query.error.message} <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button></p>}
      {query.isSuccess && (
        <PricingPolicyTable
          policies={sortedPolicies}
          owner={owner}
          togglePending={toggleStatus.isPending}
          onEdit={open}
          onToggleStatus={(policy) => toggleStatus.mutate({ id: policy.id, active: !policy.active })}
          onDelete={(policy) => { remove.reset(); setDeleting(policy); }}
        />
      )}
      {owner && editing && (
        <PricingPolicyEditModal
          editing={editing}
          isPending={save.isPending}
          isError={save.isError}
          errorMessage={save.error?.message}
          onChange={setEditing}
          onClose={() => setEditing(null)}
          onSubmit={submit}
        />
      )}
      {owner && deleting && (
        <PricingPolicyDeleteModal
          policy={deleting}
          removePending={remove.isPending}
          togglePending={toggleStatus.isPending}
          removeError={remove.isError}
          removeErrorMessage={remove.error?.message}
          onClose={() => setDeleting(null)}
          onDeactivate={() => toggleStatus.mutate({ id: deleting.id, active: false })}
          onDelete={() => remove.mutate(deleting.id)}
        />
      )}
    </section>
  );
}
