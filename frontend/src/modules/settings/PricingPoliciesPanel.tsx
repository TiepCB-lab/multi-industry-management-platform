import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listTimePricingPolicies, saveTimePricingPolicy, type TimePricingInput, type TimePricingPolicy } from '@/shared/api/managementApi';
import { Button, Modal } from '@/shared/components/ui';

const blank: TimePricingInput = { name: '', unitDurationMinutes: 60, minimumDurationMinutes: 0, ratePerUnit: 0, roundingMode: 'PRORATED' };
const rounding = { CEILING: 'Làm tròn lên', FLOOR: 'Làm tròn xuống', HALF_UP: 'Làm tròn gần nhất', PRORATED: 'Tính theo thời gian thực' } as const;

export function PricingPoliciesPanel({ tenantId, owner }: Readonly<{ tenantId: string; owner: boolean }>) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['time-pricing-policies', tenantId], queryFn: listTimePricingPolicies });
  const [editing, setEditing] = useState<{ id?: string; value: TimePricingInput } | null>(null);
  const save = useMutation({
    mutationFn: ({ id, value }: { id?: string; value: TimePricingInput }) => saveTimePricingPolicy(value, id),
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries({ queryKey: ['time-pricing-policies', tenantId] }), client.invalidateQueries({ queryKey: ['pricing-policies', tenantId] })]);
      setEditing(null);
    },
  });
  function open(policy?: TimePricingPolicy) {
    save.reset();
    setEditing(policy ? { id: policy.id, value: { ...blank, name: policy.name, ratePerUnit: policy.unitDurationMinutes === 60 ? policy.ratePerUnit : Number.NaN } } : { value: { ...blank } });
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editing && !save.isPending) save.mutate(editing);
  }
  return <section className="panel p-6 stack">
    <div className="flex justify-between gap-3"><div><h2 className="panel-title">Bảng giá thời gian</h2><p className="muted">Áp dụng cho bàn bi-a và phòng karaoke. Phiên đang mở giữ giá lúc bắt đầu.</p></div>{owner && <Button onClick={() => open()}>Thêm bảng giá</Button>}</div>
    {query.isPending && <p>Đang tải bảng giá...</p>}
    {query.isError && <p role="alert">Không tải được bảng giá: {query.error.message} <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button></p>}
    {query.isSuccess && (query.data.length === 0 ? <p className="muted">Chưa có bảng giá.</p> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Tên</th><th>Giá</th><th>Cách tính</th><th>Trạng thái</th>{owner && <th>Thao tác</th>}</tr></thead><tbody>{query.data.map(policy => <tr key={policy.id}><td>{policy.name}</td><td>{policy.ratePerUnit.toLocaleString('vi-VN')} đ / {policy.unitDurationMinutes === 60 ? 'giờ' : `${policy.unitDurationMinutes} phút`}</td><td>{rounding[policy.roundingMode]}{(policy.roundingMode !== 'PRORATED' || policy.minimumDurationMinutes !== 0) && <span className="block muted">Bảng giá cũ · tối thiểu {policy.minimumDurationMinutes} phút</span>}</td><td>{policy.active ? 'Đang hoạt động' : 'Ngừng hoạt động'}</td>{owner && <td><Button variant="secondary" size="sm" onClick={() => open(policy)}>Sửa</Button></td>}</tr>)}</tbody></table></div>)}
    {owner && editing && <Modal title={editing.id ? 'Sửa bảng giá' : 'Thêm bảng giá'} closeOnBackdrop={false} onClose={() => { if (!save.isPending) setEditing(null); }}>
      <form className="stack" onSubmit={submit}>
        <label className="field"><span className="label">Tên bảng giá *</span><input className="input" required maxLength={100} value={editing.value.name} onChange={e => setEditing({ ...editing, value: { ...editing.value, name: e.target.value } })} /></label>
        <label className="field"><span className="label">Giá một giờ (đồng) *</span><input className="input" type="number" min="0" max="9999999999999.99" step="0.01" required value={Number.isFinite(editing.value.ratePerUnit) ? editing.value.ratePerUnit : ''} onChange={e => setEditing({ ...editing, value: { ...editing.value, ratePerUnit: e.target.valueAsNumber } })} /></label>
        <p className="muted">Tiền giờ được tính theo thời gian sử dụng thực tế. Ví dụ: 60.000 đ/giờ, dùng 30 phút tính 30.000 đ.</p>
        {editing.id && <p className="muted">Lưu bảng giá này sẽ áp dụng cách tính theo thời gian thực cho phiên mở sau. Phiên đang mở vẫn giữ giá và cách tính lúc bắt đầu.</p>}
        {save.isError && <p role="alert">{save.error.message}</p>}
        <div className="flex justify-end gap-2"><Button variant="secondary" disabled={save.isPending} onClick={() => setEditing(null)}>Hủy</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Đang lưu...' : 'Lưu bảng giá'}</Button></div>
      </form>
    </Modal>}
  </section>;
}
