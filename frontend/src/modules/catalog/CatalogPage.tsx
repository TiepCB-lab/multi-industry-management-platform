import { useState, type SubmitEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { getProfile } from '@/shared/api/managementApi';
import { Badge, Button, EmptyState, Modal, PageHeader, SearchInput } from '@/shared/components/ui';
import { createCatalogItem, deleteCatalogItemPermanently, listCatalogItems, updateCatalogItem, type CatalogItemDto, type CatalogItemRequest } from './catalogApi';
import { formatThousands, parseThousands, suggestCatalogCode } from './catalogForm';
import { CategoryFilterBar, CategoryPill, filterCatalogItems } from './categoryVisuals';

const blank = (): CatalogItemRequest => ({ code: '', name: '', category: '', unit: '', basePrice: 0, itemType: 'PRODUCT', isActive: true });
const formatVnd = (value: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 }).format(value);

function CatalogItemsTable({
  visible,
  hasAnyItems,
  canManage,
  onEdit,
  onDelete,
}: Readonly<{
  visible: CatalogItemDto[];
  hasAnyItems: boolean;
  canManage: boolean;
  onEdit: (item: CatalogItemDto) => void;
  onDelete: (item: CatalogItemDto) => void;
}>) {
  if (visible.length === 0) {
    const title = hasAnyItems ? 'Không tìm thấy mặt hàng' : 'Chưa có sản phẩm hoặc dịch vụ';
    let description = canManage ? 'Thêm mặt hàng đầu tiên cho doanh nghiệp.' : 'Danh mục của doanh nghiệp hiện đang trống.';
    if (hasAnyItems) description = 'Thử từ khóa khác.';
    return <EmptyState title={title} description={description} />;
  }
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead><tr><th>Mã</th><th>Mặt hàng</th><th>Nhóm</th><th>Loại</th><th>Giá bán</th><th>Trạng thái</th>{canManage && <th>Thao tác</th>}</tr></thead>
        <tbody>
          {visible.map(item => (
            <tr key={item.id}>
              <td>{item.code}</td>
              <td>{item.name}</td>
              <td><CategoryPill category={item.category} itemType={item.itemType} /></td>
              <td>{item.itemType === 'SERVICE' ? 'Dịch vụ' : 'Sản phẩm'}</td>
              <td>{formatVnd(item.basePrice)} / {item.unit}</td>
              <td><Badge tone={item.isActive ? 'green' : 'neutral'}>{item.isActive ? 'Đang kinh doanh' : 'Tạm ngưng'}</Badge></td>
              {canManage && (
                <td>
                  <Button variant="ghost" size="sm" onClick={() => onEdit(item)}><Pencil size={14} /> Sửa</Button>{' '}
                  <Button variant="ghost" size="sm" onClick={() => onDelete(item)}><Trash2 size={14} /> Xóa</Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CatalogEditModal({
  editing,
  items,
  categories,
  codeEdited,
  priceInput,
  priceError,
  isPending,
  isError,
  errorMessage,
  onCodeChange,
  onEditingChange,
  onPriceChange,
  onClose,
  onSubmit,
}: Readonly<{
  editing: { id?: string; value: CatalogItemRequest };
  items: CatalogItemDto[];
  categories: string[];
  codeEdited: boolean;
  priceInput: string;
  priceError: boolean;
  isPending: boolean;
  isError: boolean;
  errorMessage: string | undefined;
  onCodeChange: (code: string) => void;
  onEditingChange: (next: { id?: string; value: CatalogItemRequest }) => void;
  onPriceChange: (price: string) => void;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
}>) {
  const parsedPrice = parseThousands(priceInput);
  return (
    <Modal title={editing.id ? 'Chỉnh sửa mặt hàng' : 'Thêm mặt hàng'} closeOnBackdrop={false} onClose={() => { if (!isPending) onClose(); }}>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field">
          <span className="label">Mã sản phẩm *</span>
          <input className="input" required maxLength={50} value={editing.value.code} onChange={e => onCodeChange(e.target.value)} />
          <span className="muted text-xs">Mã được gợi ý theo nhóm đã có; bạn có thể tự sửa.</span>
        </label>
        <label className="field">
          <span className="label">Tên sản phẩm *</span>
          <input className="input" required maxLength={255} value={editing.value.name} onChange={e => onEditingChange({ ...editing, value: { ...editing.value, name: e.target.value } })} />
        </label>
        <div className="form-grid">
          <label className="field">
            <span className="label">Nhóm sản phẩm *</span>
            <input
              className="input"
              list="catalog-categories"
              required
              maxLength={100}
              value={editing.value.category}
              onChange={e => {
                const category = e.target.value;
                const suggestedCode = !editing.id && !codeEdited ? suggestCatalogCode(category, items) : editing.value.code;
                onEditingChange({ ...editing, value: { ...editing.value, category, code: suggestedCode } });
              }}
            />
            <datalist id="catalog-categories">{categories.map(category => <option key={category} value={category} />)}</datalist>
            <span className="muted text-xs">Chọn nhóm đã có hoặc nhập tên nhóm mới.</span>
          </label>
          <label className="field">
            <span className="label">Đơn vị *</span>
            <input className="input" required maxLength={30} value={editing.value.unit} onChange={e => onEditingChange({ ...editing, value: { ...editing.value, unit: e.target.value } })} />
          </label>
        </div>
        <div className="form-grid">
          <label className="field">
            <span className="label">Giá bán (nghìn đồng) *</span>
            <input className="input" type="text" inputMode="decimal" required value={priceInput} onChange={e => onPriceChange(e.target.value)} aria-invalid={priceError} aria-describedby="catalog-price-help" />
            <span id="catalog-price-help" className="muted text-xs">
              Ví dụ: 25 = 25.000 đ; 25,5 = 25.500 đ.{parsedPrice !== null && ` Giá: ${formatVnd(parsedPrice)}`}
            </span>
            {priceError && <span role="alert">Nhập giá không âm, tối đa 5 chữ số sau dấu thập phân.</span>}
          </label>
          <label className="field">
            <span className="label">Loại *</span>
            <select className="select" value={editing.value.itemType} onChange={e => onEditingChange({ ...editing, value: { ...editing.value, itemType: e.target.value as CatalogItemRequest['itemType'] } })}>
              <option value="PRODUCT">Sản phẩm</option>
              <option value="SERVICE">Dịch vụ</option>
            </select>
          </label>
        </div>
        <label><input type="checkbox" checked={editing.value.isActive} onChange={e => onEditingChange({ ...editing, value: { ...editing.value, isActive: e.target.checked } })} /> Đang kinh doanh</label>
        {isError && <p role="alert" className="text-rose-700">{errorMessage}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>Hủy</Button>
          <Button type="submit" disabled={isPending}>{isPending ? 'Đang lưu...' : 'Lưu sản phẩm'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function CatalogPage() {
  const { session } = useAuth();
  return <CatalogContent key={session?.tenantId} tenantId={session?.tenantId ?? ''} />;
}

function CatalogContent({ tenantId }: Readonly<{ tenantId: string }>) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const key = ['catalog', tenantId];
  const query = useQuery({ queryKey: key, queryFn: listCatalogItems, enabled: !!tenantId });
  const profile = useQuery({ queryKey: ['profile', tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const canManage = profile.data?.roles.includes('ROLE_BUSINESS_OWNER') ?? false;
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [editing, setEditing] = useState<{ id?: string; value: CatalogItemRequest } | null>(null);
  const [codeEdited, setCodeEdited] = useState(false);
  const [priceInput, setPriceInput] = useState('');
  const [priceError, setPriceError] = useState(false);
  const [deleting, setDeleting] = useState<CatalogItemDto | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const save = useMutation({
    mutationFn: ({ id, value }: { id?: string; value: CatalogItemRequest }) => id ? updateCatalogItem(id, value) : createCatalogItem(value),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: key }); setEditing(null); },
  });
  const remove = useMutation({
    mutationFn: deleteCatalogItemPermanently,
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: key }); setDeleting(null); setConfirmation(''); },
  });
  const items = query.data ?? [];
  const { categories, activeCategory, counts: categoryCounts, itemTypes: categoryTypes, visible } = filterCatalogItems(items, categoryFilter, search);

  function open(item?: CatalogItemDto) {
    save.reset();
    setCodeEdited(false);
    setPriceInput(item ? formatThousands(item.basePrice) : '');
    setPriceError(false);
    setEditing(item ? { id: item.id, value: { code: item.code, name: item.name, category: item.category, unit: item.unit, basePrice: item.basePrice, itemType: item.itemType, isActive: item.isActive } } : { value: blank() });
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !editing || save.isPending) return;
    const value = editing.value;
    const basePrice = parseThousands(priceInput);
    if (basePrice === null) { setPriceError(true); return; }
    save.mutate({ ...editing, value: { ...value, basePrice, code: value.code.trim(), name: value.name.trim(), category: value.category.trim(), unit: value.unit.trim() } });
  }

  return <div className="stack">
    <PageHeader title="Danh mục sản phẩm và dịch vụ" description="Danh mục dùng chung trong doanh nghiệp." actions={canManage ? <Button onClick={() => open()}><Plus size={17} /> Thêm mặt hàng</Button> : undefined} />
    {profile.isError && <div role="alert">Không kiểm tra được quyền quản lý danh mục. <Button variant="secondary" onClick={() => void profile.refetch()}>Thử lại</Button></div>}
    <section className="panel">
      <div className="toolbar catalog-toolbar">
        <CategoryFilterBar categories={categories} selected={activeCategory} counts={categoryCounts} total={items.length} itemTypes={categoryTypes} onSelect={setCategoryFilter} />
        <SearchInput value={search} onChange={setSearch} placeholder="Tìm mã, tên, nhóm sản phẩm..." />
      </div>
      {query.isPending && <output className="block p-5">Đang tải danh mục...</output>}
      {query.isError && <div className="p-5" role="alert">
        <p>Không tải được danh mục: {query.error.message}</p>
        <Button variant="secondary" onClick={() => void query.refetch()}>Thử lại</Button>
      </div>}
      {query.isSuccess && (
        <CatalogItemsTable
          visible={visible}
          hasAnyItems={items.length > 0}
          canManage={canManage}
          onEdit={open}
          onDelete={(item) => { remove.reset(); setConfirmation(''); setDeleting(item); }}
        />
      )}
    </section>
    {canManage && editing && (
      <CatalogEditModal
        editing={editing}
        items={items}
        categories={categories}
        codeEdited={codeEdited}
        priceInput={priceInput}
        priceError={priceError}
        isPending={save.isPending}
        isError={save.isError}
        errorMessage={save.error?.message}
        onCodeChange={(code) => { setCodeEdited(true); setEditing({ ...editing, value: { ...editing.value, code } }); }}
        onEditingChange={setEditing}
        onPriceChange={(price) => { setPriceInput(price); setPriceError(false); }}
        onClose={() => setEditing(null)}
        onSubmit={submit}
      />
    )}
    {canManage && deleting && <Modal title="Xóa vĩnh viễn mặt hàng" description="Hành động này không thể hoàn tác." onClose={() => { if (!remove.isPending) setDeleting(null); }}>
      <form className="stack" onSubmit={event => { event.preventDefault(); if (!remove.isPending && confirmation === deleting.code) remove.mutate(deleting.id); }}>
        <p>Bạn đang xóa <strong>{deleting.name}</strong> ({deleting.code}). Mặt hàng đã xuất hiện trong đơn hàng không thể xóa; hãy ngừng kinh doanh để giữ lịch sử.</p>
        <label className="field"><span className="label">Nhập mã <strong>{deleting.code}</strong> để xác nhận</span><input className="input" value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" /></label>
        {remove.isError && <p role="alert">{remove.error.message}</p>}
        <div className="flex justify-end gap-2"><Button variant="secondary" disabled={remove.isPending} onClick={() => setDeleting(null)}>Hủy</Button><Button variant="danger" type="submit" disabled={remove.isPending || confirmation !== deleting.code}>{remove.isPending ? 'Đang xóa...' : 'Xóa vĩnh viễn'}</Button></div>
      </form>
    </Modal>}
  </div>;
}

export default CatalogPage;
