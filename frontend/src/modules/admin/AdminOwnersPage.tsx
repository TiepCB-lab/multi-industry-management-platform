import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, KeyRound, LockOpen } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import {
  activateAdminOwner,
  deactivateAdminOwner,
  formatAdminDate,
  listAdminOwners,
  resetAdminOwnerPassword,
  unlockAdminOwner,
  updateAdminOwner,
  type AdminOwnerSummary,
} from './adminApi';

const PAGE_SIZE = 15;

export function AdminOwnersPage() {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<AdminOwnerSummary | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminOwnerSummary | null>(null);
  const [toggleTarget, setToggleTarget] = useState<AdminOwnerSummary | null>(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const listQuery = useQuery({
    queryKey: ['admin-owners', search, status, page],
    queryFn: () => listAdminOwners({ search, status, page, size: PAGE_SIZE }),
  });

  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['admin-owners'] }),
      client.invalidateQueries({ queryKey: ['admin-tenants'] }),
      client.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      client.invalidateQueries({ queryKey: ['admin-audit'] }),
    ]);
  };

  const toggleMutation = useMutation({
    mutationFn: (owner: AdminOwnerSummary) =>
      owner.status === 'ACTIVE' ? deactivateAdminOwner(owner.id) : activateAdminOwner(owner.id),
    onSuccess: async (updated) => {
      setToggleTarget(null);
      setActionError('');
      setNotice(updated.status === 'ACTIVE'
        ? `Đã kích hoạt lại tài khoản @${updated.username}.`
        : `Đã vô hiệu hóa tài khoản @${updated.username} và thu hồi phiên đăng nhập.`);
      await refresh();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái tài khoản.'),
  });

  const unlockMutation = useMutation({
    mutationFn: (owner: AdminOwnerSummary) => unlockAdminOwner(owner.id),
    onSuccess: async (updated) => {
      setNotice(`Đã mở khóa đăng nhập cho tài khoản @${updated.username}.`);
      await refresh();
    },
    onError: (err) => setNotice(err instanceof Error ? err.message : 'Không thể mở khóa tài khoản.'),
  });

  const data = listQuery.data;
  const items = data?.items ?? [];
  const isDeactivating = toggleTarget?.status === 'ACTIVE';
  let toggleSubmitLabel = isDeactivating ? 'Vô hiệu hóa' : 'Kích hoạt lại';
  if (toggleMutation.isPending) toggleSubmitLabel = 'Đang xử lý…';

  return (
    <div className="stack">
      <PageHeader
        eyebrow="QUẢN TRỊ TÀI KHOẢN"
        title="Chủ doanh nghiệp (Owner)"
        description="Quản lý thông tin, trạng thái hoạt động, đặt lại mật khẩu và mở khóa tài khoản chủ doanh nghiệp trên toàn nền tảng."
      />

      {notice && (
        <output className="branch-notice block" style={{ margin: 0, background: '#eaf4ed', borderColor: '#c7e2d0', color: '#176547' }}>
          {notice}
        </output>
      )}

      <section className="panel">
        <div className="toolbar flex-wrap">
          <SearchInput
            value={search}
            onChange={(value) => { setSearch(value); setPage(0); }}
            placeholder="Tìm theo tên, username, email hoặc doanh nghiệp…"
          />
          <div className="filters">
            <select
              aria-label="Lọc theo trạng thái tài khoản"
              className="select"
              style={{ width: 170 }}
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPage(0); }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="INACTIVE">Ngừng kích hoạt</option>
            </select>
          </div>
        </div>

        {listQuery.isPending && <p className="p-6 muted">Đang tải danh sách chủ doanh nghiệp…</p>}

        {listQuery.isError && (
          <div className="p-6 stack" role="alert">
            <p className="text-rose-700 m-0">
              {listQuery.error instanceof Error ? listQuery.error.message : 'Không thể tải danh sách chủ doanh nghiệp.'}
            </p>
            <div><Button variant="secondary" onClick={() => { void listQuery.refetch(); }}>Thử lại</Button></div>
          </div>
        )}

        {data && items.length === 0 && (
          <EmptyState
            title="Không tìm thấy chủ doanh nghiệp"
            description="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái."
          />
        )}

        {data && items.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Chủ doanh nghiệp</th>
                    <th>Doanh nghiệp</th>
                    <th>Email</th>
                    <th>Trạng thái</th>
                    <th>Bảo mật</th>
                    <th>Ngày tạo</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((owner) => (
                    <tr key={owner.id}>
                      <td>
                        <span className="cell-main">{owner.fullName}</span>
                        <span className="cell-sub">@{owner.username}</span>
                      </td>
                      <td>
                        <span className="cell-main">{owner.tenantName}</span>
                        <span className="cell-sub">{owner.tenantCode}</span>
                      </td>
                      <td>{owner.email ?? '—'}</td>
                      <td>
                        <Badge tone={owner.status === 'ACTIVE' ? 'green' : 'neutral'}>
                          {owner.status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng kích hoạt'}
                        </Badge>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {owner.locked && <Badge tone="red">Tạm khóa</Badge>}
                          {owner.mustChangePassword && <Badge tone="amber">Chờ đổi MK</Badge>}
                          {!owner.locked && !owner.mustChangePassword && <span className="muted">Bình thường</span>}
                        </div>
                      </td>
                      <td>{formatAdminDate(owner.createdAt)}</td>
                      <td className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="secondary" size="sm" onClick={() => setEditing(owner)}>Sửa</Button>
                          <Button variant="secondary" size="sm" onClick={() => setResetTarget(owner)}>
                            <KeyRound size={13} /> Đặt lại MK
                          </Button>
                          {owner.locked && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={unlockMutation.isPending}
                              onClick={() => unlockMutation.mutate(owner)}
                            >
                              <LockOpen size={13} /> Mở khóa
                            </Button>
                          )}
                          <Button
                            variant={owner.status === 'ACTIVE' ? 'danger' : 'secondary'}
                            size="sm"
                            onClick={() => { setActionError(''); setToggleTarget(owner); }}
                          >
                            {owner.status === 'ACTIVE' ? 'Vô hiệu hóa' : 'Kích hoạt'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between px-5 py-4 border-t" style={{ borderColor: 'var(--rule)' }}>
              <span className="muted text-xs">
                Trang {data.page + 1} / {Math.max(1, data.totalPages)} ({data.totalElements} tài khoản)
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Trước</Button>
                <Button variant="secondary" size="sm" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Sau</Button>
              </div>
            </div>
          </>
        )}
      </section>

      {editing && (
        <EditOwnerModal
          owner={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setNotice(`Đã cập nhật thông tin tài khoản @${editing.username}.`);
            setEditing(null);
            await refresh();
          }}
        />
      )}

      {resetTarget && (
        <ResetPasswordModal
          owner={resetTarget}
          onClose={() => setResetTarget(null)}
          onReset={async () => {
            setNotice(`Đã đặt lại mật khẩu cho @${resetTarget.username}. Người dùng sẽ phải đổi mật khẩu khi đăng nhập lại.`);
            setResetTarget(null);
            await refresh();
          }}
        />
      )}

      {toggleTarget && (
        <Modal
          title={toggleTarget.status === 'ACTIVE' ? 'Vô hiệu hóa tài khoản Owner' : 'Kích hoạt lại tài khoản Owner'}
          description={
            toggleTarget.status === 'ACTIVE'
              ? `Vô hiệu hóa @${toggleTarget.username} (${toggleTarget.tenantName}) sẽ thu hồi ngay mọi JWT đang hoạt động của tài khoản này.`
              : `Kích hoạt lại @${toggleTarget.username} (${toggleTarget.tenantName}). Các token cũ trước đây vẫn giữ trạng thái bị thu hồi.`
          }
          closeOnBackdrop={false}
          onClose={() => { if (!toggleMutation.isPending) setToggleTarget(null); }}
        >
          <div className="stack">
            {actionError && <p role="alert" className="text-rose-700 m-0">{actionError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={toggleMutation.isPending} onClick={() => setToggleTarget(null)}>Hủy</Button>
              <Button
                variant={isDeactivating ? 'danger' : 'primary'}
                disabled={toggleMutation.isPending}
                onClick={() => toggleMutation.mutate(toggleTarget)}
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

function EditOwnerModal({ owner, onClose, onSaved }: Readonly<{ owner: AdminOwnerSummary; onClose: () => void; onSaved: () => Promise<void> }>) {
  const [fullName, setFullName] = useState(owner.fullName);
  const [email, setEmail] = useState(owner.email ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await updateAdminOwner(owner.id, { fullName: fullName.trim(), email: email.trim() || undefined });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật chủ doanh nghiệp.');
      setBusy(false);
    }
  };

  return (
    <Modal title="Cập nhật thông tin Owner" description={`@${owner.username} · ${owner.tenantName}`} closeOnBackdrop={false} onClose={() => { if (!busy) onClose(); }}>
      <form className="stack" onSubmit={(e) => { void submit(e); }}>
        <label className="field">
          <span>Họ và tên *</span>
          <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={255} required />
        </label>
        <label className="field">
          <span>Email</span>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} />
        </label>
        {error && <p role="alert" className="text-rose-700 m-0">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ owner, onClose, onReset }: Readonly<{ owner: AdminOwnerSummary; onClose: () => void; onReset: () => Promise<void> }>) {
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await resetAdminOwnerPassword(owner.id, newPassword);
      await onReset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Đặt lại mật khẩu Owner"
      description={`Tài khoản @${owner.username} sẽ bị thu hồi mọi phiên cũ và bắt buộc đổi mật khẩu mới khi đăng nhập.`}
      closeOnBackdrop={false}
      onClose={() => { if (!busy) onClose(); }}
    >
      <form className="stack" onSubmit={(e) => { void submit(e); }}>
        <label className="field">
          <span>Mật khẩu tạm mới (tối thiểu 8 ký tự) *</span>
          <div className="relative flex items-center">
            <input
              className="input pr-10"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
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
        {error && <p role="alert" className="text-rose-700 m-0">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Đang đặt lại…' : 'Đặt lại mật khẩu'}</Button>
        </div>
      </form>
    </Modal>
  );
}
