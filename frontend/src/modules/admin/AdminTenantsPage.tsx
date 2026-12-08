import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Eye, EyeOff, Plus, UserPlus } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import {
  activateAdminTenant,
  formatAdminDate,
  getAdminTenant,
  INDUSTRY_LABELS,
  listAdminTenants,
  provisionTenant,
  provisionTenantOwner,
  suspendAdminTenant,
  TENANT_STATUS_LABELS,
  updateAdminTenant,
  type AdminTenantSummary,
  type CustomerIndustryType,
} from './adminApi';

const PAGE_SIZE = 15;

export function AdminTenantsPage() {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<AdminTenantSummary | null>(null);
  const [toggleError, setToggleError] = useState('');

  const listQuery = useQuery({
    queryKey: ['admin-tenants', search, industry, status, page],
    queryFn: () => listAdminTenants({ search, industry, status, page, size: PAGE_SIZE }),
  });

  const refreshAll = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['admin-tenants'] }),
      client.invalidateQueries({ queryKey: ['admin-tenant-detail'] }),
      client.invalidateQueries({ queryKey: ['admin-owners'] }),
      client.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      client.invalidateQueries({ queryKey: ['admin-audit'] }),
    ]);
  };

  const toggleStatusMutation = useMutation({
    mutationFn: (tenant: AdminTenantSummary) =>
      tenant.status === 'ACTIVE' ? suspendAdminTenant(tenant.id) : activateAdminTenant(tenant.id),
    onSuccess: async () => {
      setConfirmToggle(null);
      setToggleError('');
      await refreshAll();
    },
    onError: (err) => {
      setToggleError(err instanceof Error ? err.message : 'Không thể thay đổi trạng thái doanh nghiệp.');
    },
  });

  const data = listQuery.data;
  const items = data?.items ?? [];
  const isSuspending = confirmToggle?.status === 'ACTIVE';
  let toggleSubmitLabel = isSuspending ? 'Đình chỉ doanh nghiệp' : 'Kích hoạt lại';
  if (toggleStatusMutation.isPending) toggleSubmitLabel = 'Đang xử lý…';

  return (
    <div className="stack">
      <PageHeader
        eyebrow="QUẢN TRỊ DOANH NGHIỆP"
        title="Danh sách doanh nghiệp"
        description="Cấp phát doanh nghiệp mới kèm chủ doanh nghiệp, chỉnh sửa thông tin hành chính và quản lý trạng thái hoạt động."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus size={16} /> Tạo doanh nghiệp mới
          </Button>
        }
      />

      <section className="panel">
        <div className="toolbar flex-wrap">
          <SearchInput
            value={search}
            onChange={(value) => { setSearch(value); setPage(0); }}
            placeholder="Tìm theo mã hoặc tên doanh nghiệp…"
          />
          <div className="filters">
            <select
              aria-label="Lọc theo ngành"
              className="select"
              style={{ width: 175 }}
              value={industry}
              onChange={(e) => { setIndustry(e.target.value); setPage(0); }}
            >
              <option value="">Tất cả ngành</option>
              <option value="FNB_RESTAURANT">Nhà hàng / F&B</option>
              <option value="ENTERTAINMENT_BILLIARDS">Bi-a</option>
              <option value="ENTERTAINMENT_KARAOKE">Karaoke</option>
            </select>
            <select
              aria-label="Lọc theo trạng thái"
              className="select"
              style={{ width: 165 }}
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(0); }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="SUSPENDED">Tạm đình chỉ</option>
              <option value="CLOSED">Đã đóng</option>
            </select>
          </div>
        </div>

        {listQuery.isPending && <p className="p-6 muted">Đang tải danh sách doanh nghiệp…</p>}

        {listQuery.isError && (
          <div className="p-6 stack" role="alert">
            <p className="text-rose-700 m-0">
              {listQuery.error instanceof Error ? listQuery.error.message : 'Không thể tải danh sách doanh nghiệp.'}
            </p>
            <div><Button variant="secondary" onClick={() => { void listQuery.refetch(); }}>Thử lại</Button></div>
          </div>
        )}

        {data && items.length === 0 && (
          <EmptyState
            title="Chưa có doanh nghiệp phù hợp"
            description="Thử thay đổi bộ lọc hoặc tạo mới một doanh nghiệp cùng tài khoản chủ doanh nghiệp."
            action={<Button onClick={() => setCreateOpen(true)}><Plus size={15} /> Tạo doanh nghiệp mới</Button>}
          />
        )}

        {data && items.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Doanh nghiệp</th>
                    <th>Ngành nghề</th>
                    <th>Chủ doanh nghiệp</th>
                    <th>Chi nhánh</th>
                    <th>Trạng thái</th>
                    <th>Ngày tạo</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((tenant) => {
                    const statusMeta = TENANT_STATUS_LABELS[tenant.status] ?? { label: tenant.status, tone: 'neutral' as const };
                    const extraOwnersSuffix = tenant.ownerCount > 1 ? ` (+${tenant.ownerCount - 1})` : '';
                    return (
                      <tr key={tenant.id}>
                        <td>
                          <span className="cell-main">{tenant.name}</span>
                          <span className="cell-sub">{tenant.code}</span>
                        </td>
                        <td>{INDUSTRY_LABELS[tenant.industryType] ?? tenant.industryType}</td>
                        <td>
                          {tenant.ownerCount > 0 ? (
                            <>
                              <span className="cell-main">{tenant.primaryOwnerFullName}</span>
                              <span className="cell-sub">@{tenant.primaryOwnerUsername}{extraOwnersSuffix}</span>
                            </>
                          ) : (
                            <Badge tone="amber">Chưa có Owner</Badge>
                          )}
                        </td>
                        <td>{tenant.branchCount}</td>
                        <td><Badge tone={statusMeta.tone}>{statusMeta.label}</Badge></td>
                        <td>{formatAdminDate(tenant.createdAt)}</td>
                        <td className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="secondary" size="sm" onClick={() => setSelectedId(tenant.id)}>Chi tiết</Button>
                            {tenant.status !== 'CLOSED' && (
                              <Button
                                variant={tenant.status === 'ACTIVE' ? 'danger' : 'secondary'}
                                size="sm"
                                onClick={() => { setToggleError(''); setConfirmToggle(tenant); }}
                              >
                                {tenant.status === 'ACTIVE' ? 'Đình chỉ' : 'Kích hoạt'}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between px-5 py-4 border-t" style={{ borderColor: 'var(--rule)' }}>
              <span className="muted text-xs">
                Hiển thị trang {data.page + 1} / {Math.max(1, data.totalPages)} ({data.totalElements} doanh nghiệp)
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Trước</Button>
                <Button variant="secondary" size="sm" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Sau</Button>
              </div>
            </div>
          </>
        )}
      </section>

      {createOpen && (
        <ProvisionTenantModal
          onClose={() => setCreateOpen(false)}
          onCreated={async () => { setCreateOpen(false); await refreshAll(); }}
        />
      )}

      {selectedId && (
        <TenantDetailModal
          tenantId={selectedId}
          onClose={() => setSelectedId(null)}
          onUpdated={refreshAll}
        />
      )}

      {confirmToggle && (
        <Modal
          title={confirmToggle.status === 'ACTIVE' ? 'Xác nhận đình chỉ doanh nghiệp' : 'Xác nhận kích hoạt lại doanh nghiệp'}
          description={
            confirmToggle.status === 'ACTIVE'
              ? `Đình chỉ "${confirmToggle.name}" (${confirmToggle.code}) sẽ thu hồi ngay mọi phiên đăng nhập của doanh nghiệp này. Thao tác bị chặn nếu còn đơn chưa hoàn tất hoặc phiên đang hoạt động.`
              : `Kích hoạt lại "${confirmToggle.name}" (${confirmToggle.code}) cho phép người dùng đăng nhập lại. Các token cũ trước đó không được phục hồi.`
          }
          closeOnBackdrop={false}
          onClose={() => { if (!toggleStatusMutation.isPending) setConfirmToggle(null); }}
        >
          <div className="stack">
            {toggleError && <p role="alert" className="text-rose-700 m-0">{toggleError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={toggleStatusMutation.isPending} onClick={() => setConfirmToggle(null)}>Hủy</Button>
              <Button
                variant={isSuspending ? 'danger' : 'primary'}
                disabled={toggleStatusMutation.isPending}
                onClick={() => toggleStatusMutation.mutate(confirmToggle)}
              >
                {toggleSubmitLabel}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ProvisionTenantModal({ onClose, onCreated }: Readonly<{ onClose: () => void; onCreated: () => Promise<void> }>) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [industryType, setIndustryType] = useState<CustomerIndustryType>('FNB_RESTAURANT');
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerUsername, setOwnerUsername] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await provisionTenant({
        code: code.trim(),
        name: name.trim(),
        industryType,
        ownerFullName: ownerFullName.trim(),
        ownerUsername: ownerUsername.trim(),
        ownerEmail: ownerEmail.trim() || undefined,
        ownerPassword,
      });
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo doanh nghiệp.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Tạo doanh nghiệp mới"
      description="Khởi tạo đồng thời doanh nghiệp và tài khoản Chủ doanh nghiệp (bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên)."
      wide
      closeOnBackdrop={false}
      onClose={() => { if (!busy) onClose(); }}
    >
      <form className="stack" onSubmit={(e) => { void submit(e); }}>
        <div className="form-grid">
          <label className="field">
            <span>Mã doanh nghiệp *</span>
            <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="VD: CAFE-SG-01" maxLength={50} required />
          </label>
          <label className="field">
            <span>Ngành kinh doanh *</span>
            <select className="select" value={industryType} onChange={(e) => setIndustryType(e.target.value as CustomerIndustryType)}>
              <option value="FNB_RESTAURANT">Nhà hàng / F&B</option>
              <option value="ENTERTAINMENT_BILLIARDS">Bi-a</option>
              <option value="ENTERTAINMENT_KARAOKE">Karaoke</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span>Tên doanh nghiệp *</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Cà phê Sài Gòn" maxLength={255} required />
        </label>

        <div className="divider my-0" />
        <strong className="text-xs" style={{ color: '#294432' }}>Tài khoản Chủ doanh nghiệp (Owner)</strong>

        <div className="form-grid">
          <label className="field">
            <span>Họ và tên *</span>
            <input className="input" value={ownerFullName} onChange={(e) => setOwnerFullName(e.target.value)} maxLength={255} required />
          </label>
          <label className="field">
            <span>Tên đăng nhập *</span>
            <input className="input" value={ownerUsername} onChange={(e) => setOwnerUsername(e.target.value)} placeholder="3–100 ký tự, không khoảng trắng" maxLength={100} required />
          </label>
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Email (không bắt buộc)</span>
            <input className="input" type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} maxLength={255} />
          </label>
          <label className="field">
            <span>Mật khẩu khởi tạo (tối thiểu 8 ký tự) *</span>
            <div className="relative flex items-center">
              <input
                className="input pr-10"
                type={showPassword ? 'text' : 'password'}
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                minLength={8}
                maxLength={72}
                required
              />
              <button
                type="button"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="icon-button absolute right-1"
                onClick={() => setShowPassword((p) => !p)}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>
        </div>

        {error && <p role="alert" className="text-rose-700 m-0">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Đang khởi tạo…' : 'Tạo doanh nghiệp'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function TenantDetailModal({
  tenantId,
  onClose,
  onUpdated,
}: Readonly<{ tenantId: string; onClose: () => void; onUpdated: () => Promise<void> }>) {
  const detailQuery = useQuery({
    queryKey: ['admin-tenant-detail', tenantId],
    queryFn: () => getAdminTenant(tenantId),
  });

  const [editName, setEditName] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  const [ownerFormOpen, setOwnerFormOpen] = useState(false);
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerUsername, setOwnerUsername] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerError, setOwnerError] = useState('');

  const updateMutation = useMutation({
    mutationFn: (name: string) => updateAdminTenant(tenantId, name),
    onSuccess: async () => {
      setEditName(null);
      setSaveError('');
      await onUpdated();
    },
    onError: (err) => setSaveError(err instanceof Error ? err.message : 'Không thể cập nhật tên doanh nghiệp.'),
  });

  const createOwnerMutation = useMutation({
    mutationFn: () =>
      provisionTenantOwner(tenantId, {
        fullName: ownerFullName.trim(),
        username: ownerUsername.trim(),
        email: ownerEmail.trim() || undefined,
        password: ownerPassword,
      }),
    onSuccess: async () => {
      setOwnerFormOpen(false);
      setOwnerFullName('');
      setOwnerUsername('');
      setOwnerEmail('');
      setOwnerPassword('');
      setOwnerError('');
      await onUpdated();
    },
    onError: (err) => setOwnerError(err instanceof Error ? err.message : 'Không thể cấp tài khoản chủ doanh nghiệp.'),
  });

  const tenant = detailQuery.data;

  return (
    <Modal title="Chi tiết doanh nghiệp" description={tenant ? `${tenant.code} · ${INDUSTRY_LABELS[tenant.industryType] ?? tenant.industryType}` : undefined} wide onClose={onClose}>
      {detailQuery.isPending && <p className="muted">Đang tải thông tin doanh nghiệp…</p>}
      {detailQuery.isError && <p role="alert" className="text-rose-700">{detailQuery.error instanceof Error ? detailQuery.error.message : 'Không thể tải chi tiết.'}</p>}
      {tenant && (
        <div className="stack">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline">
              <Building2 size={18} />
              <strong>{tenant.name}</strong>
              <Badge tone={(TENANT_STATUS_LABELS[tenant.status] ?? { tone: 'neutral' }).tone}>
                {(TENANT_STATUS_LABELS[tenant.status] ?? { label: tenant.status }).label}
              </Badge>
            </div>
            <span className="muted text-xs">Chi nhánh: <strong>{tenant.branchCount}</strong> · Tạo lúc {formatAdminDate(tenant.createdAt)}</span>
          </div>

          {tenant.status !== 'CLOSED' && (
            <form
              className="flex items-end gap-2 flex-wrap"
              onSubmit={(e) => {
                e.preventDefault();
                const next = (editName ?? tenant.name).trim();
                if (next) updateMutation.mutate(next);
              }}
            >
              <label className="field flex-1" style={{ minWidth: 220 }}>
                <span>Tên doanh nghiệp (hành chính)</span>
                <input
                  className="input"
                  value={editName ?? tenant.name}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={255}
                  required
                />
              </label>
              <Button type="submit" variant="secondary" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'Đang lưu…' : 'Lưu tên'}
              </Button>
            </form>
          )}
          {saveError && <p role="alert" className="text-rose-700 m-0">{saveError}</p>}

          <div className="divider my-0" />

          <div className="flex items-center justify-between gap-2">
            <strong className="text-xs">Tài khoản Chủ doanh nghiệp ({tenant.owners.length})</strong>
            {tenant.owners.length === 0 && tenant.status !== 'CLOSED' && !ownerFormOpen && (
              <Button size="sm" onClick={() => setOwnerFormOpen(true)}>
                <UserPlus size={14} /> Cấp tài khoản Owner
              </Button>
            )}
          </div>

          {tenant.owners.length > 0 ? (
            <div className="branch-list">
              {tenant.owners.map((owner) => (
                <div key={owner.id} className="branch-row">
                  <div className="branch-row-details">
                    <strong>{owner.fullName} (@{owner.username})</strong>
                    <span>{owner.email ?? 'Chưa có email'} · {owner.mustChangePassword ? 'Chờ đổi mật khẩu lần đầu' : 'Đã đổi mật khẩu'}</span>
                  </div>
                  <Badge tone={owner.status === 'ACTIVE' ? 'green' : 'neutral'}>
                    {owner.status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng kích hoạt'}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted text-xs m-0">Doanh nghiệp này chưa có tài khoản Chủ doanh nghiệp.</p>
          )}

          {ownerFormOpen && (
            <form
              className="panel p-4 stack"
              onSubmit={(e) => { e.preventDefault(); createOwnerMutation.mutate(); }}
            >
              <div className="form-grid">
                <label className="field"><span>Họ tên *</span><input className="input" value={ownerFullName} onChange={(e) => setOwnerFullName(e.target.value)} required /></label>
                <label className="field"><span>Tên đăng nhập *</span><input className="input" value={ownerUsername} onChange={(e) => setOwnerUsername(e.target.value)} required /></label>
              </div>
              <div className="form-grid">
                <label className="field"><span>Email</span><input className="input" type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} /></label>
                <label className="field"><span>Mật khẩu tạm (≥ 8 ký tự) *</span><input className="input" type="password" minLength={8} maxLength={72} value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} required /></label>
              </div>
              {ownerError && <p role="alert" className="text-rose-700 m-0">{ownerError}</p>}
              <div className="flex justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setOwnerFormOpen(false)}>Hủy</Button>
                <Button type="submit" size="sm" disabled={createOwnerMutation.isPending}>
                  {createOwnerMutation.isPending ? 'Đang cấp…' : 'Cấp tài khoản'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
