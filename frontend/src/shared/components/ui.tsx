import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Search, X, Inbox, type LucideIcon } from 'lucide-react';
import { HISTORY_PAGE_SIZE, HISTORY_RANGE_OPTIONS, type HistoryRangePreset } from '@/shared/lib/historyRange';
import { cn } from '@/shared/lib/utils';

export function Button({ className, variant = 'primary', size, type = 'button', ...props }: Readonly<ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' }>) { return <button type={type} className={cn('button', `button-${variant}`, size === 'sm' && 'button-sm', className)} {...props} />; }
export function Badge({ children, tone = 'neutral' }: Readonly<{ children: ReactNode; tone?: 'green' | 'amber' | 'red' | 'blue' | 'neutral' }>) { return <span className={`badge badge-${tone}`}><span className="badge-dot" />{children}</span>; }
export function PageHeader({ eyebrow, title, description, actions }: Readonly<{ eyebrow?: string; title: string; description?: string; actions?: ReactNode }>) { return <header className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</header>; }
export function Modal({ title, description, onClose, children, wide, instant = false, closeOnBackdrop = true }: Readonly<{ title: string; description?: string; onClose: () => void; children: ReactNode; wide?: boolean; instant?: boolean; closeOnBackdrop?: boolean }>) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>('[data-autofocus="true"]')?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleBackdropClick = (event: MouseEvent) => {
      if (!closeOnBackdrop || !dialog || event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      if (outside) closeRef.current();
    };
    dialog?.addEventListener('click', handleBackdropClick);

    return () => {
      dialog?.removeEventListener('click', handleBackdropClick);
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previous instanceof HTMLElement) {
        previous.focus();
      }
    };
  }, [closeOnBackdrop]);

  return (
    <dialog
      ref={ref}
      className={cn('modal', wide && 'modal-wide', instant && 'modal-instant')}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      aria-labelledby="modal-heading"
    >
      <div className="modal-header">
        <div>
          <h2 id="modal-heading">{title}</h2>
          {description && <p className="muted">{description}</p>}
        </div>
        <button type="button" className="icon-button" aria-label="Đóng cửa sổ" onClick={onClose}><X size={19} /></button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
export function EmptyState({ title, description, action }: Readonly<{ title: string; description?: string; action?: ReactNode }>) { return <div className="empty-state"><div className="empty-icon"><Inbox size={28} /></div><h3>{title}</h3>{description && <p>{description}</p>}{action}</div>; }
export function SearchInput({ value, onChange, placeholder = 'Tìm kiếm…', autoFocus = false }: Readonly<{ value: string; onChange: (value: string) => void; placeholder?: string; autoFocus?: boolean }>) {
  const labelRef = useRef<HTMLLabelElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const label = labelRef.current;
    if (!label) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (event.target === inputRef.current) return;
      if (event.target instanceof Element && event.target.closest('button')) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    label.addEventListener('mousedown', handleMouseDown);
    return () => label.removeEventListener('mousedown', handleMouseDown);
  }, []);

  return (
    <label ref={labelRef} className="search-input">
      <Search size={17} aria-hidden="true" />
      <input ref={inputRef} aria-label={placeholder} value={value} placeholder={placeholder} data-autofocus={autoFocus ? 'true' : undefined} onChange={(event) => onChange(event.target.value)} />
      {value && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => { onChange(''); inputRef.current?.focus(); }}><X size={15} /></button>}
    </label>
  );
}
export function StatCard({ label, value, detail, icon: Icon, tone = 'green' }: Readonly<{ label: string; value: ReactNode; detail?: ReactNode; icon: LucideIcon; tone?: string }>) { return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon stat-icon-${tone}`}><Icon size={19} strokeWidth={1.8} /></span></div><div className="stat-value">{value}</div>{detail && <div className="stat-detail">{detail}</div>}</div>; }

export function OperationalListPanel({
  title,
  tabListLabel,
  rangeGroupLabel,
  searchPlaceholder,
  itemNoun,
  listTab,
  activeCount,
  hasMore,
  search,
  historyRange,
  isFetching,
  onTabChange,
  onSearchChange,
  onRangeChange,
  onLoadMore,
  onRefresh,
  children,
}: Readonly<{
  title: string;
  tabListLabel: string;
  rangeGroupLabel: string;
  searchPlaceholder: string;
  itemNoun: string;
  listTab: 'active' | 'history';
  activeCount: number;
  hasMore: boolean;
  search: string;
  historyRange: HistoryRangePreset;
  isFetching: boolean;
  onTabChange: (tab: 'active' | 'history') => void;
  onSearchChange: (value: string) => void;
  onRangeChange: (preset: HistoryRangePreset) => void;
  onLoadMore: () => void;
  onRefresh: () => void;
  children: ReactNode;
}>) {
  return (
    <section className="panel order-list-panel">
      <div className="panel-header">
        <h2 className="panel-title">{title}</h2>
        <Button variant="secondary" size="sm" disabled={isFetching} onClick={onRefresh}>
          {isFetching ? 'Đang tải…' : 'Làm mới'}
        </Button>
      </div>
      <div className="order-list-controls">
        <div className="tabs" role="tablist" aria-label={tabListLabel}>
          <button type="button" role="tab" aria-selected={listTab === 'active'} className={`tab ${listTab === 'active' ? 'active' : ''}`} onClick={() => onTabChange('active')}>
            Đang hoạt động ({activeCount})
          </button>
          <button type="button" role="tab" aria-selected={listTab === 'history'} className={`tab ${listTab === 'history' ? 'active' : ''}`} onClick={() => onTabChange('history')}>
            Lịch sử
          </button>
        </div>
        <SearchInput value={search} onChange={onSearchChange} placeholder={searchPlaceholder} />
        {listTab === 'history' && (
          <fieldset className="resource-filter-group" aria-label={rangeGroupLabel}>
            {HISTORY_RANGE_OPTIONS.map((option) => (
              <button key={option.id} type="button" className={`filter-chip ${historyRange === option.id ? 'active' : ''}`} onClick={() => onRangeChange(option.id)}>
                {option.label}
              </button>
            ))}
          </fieldset>
        )}
      </div>
      <div className="order-list-scroll">
        {children}
        {listTab === 'history' && hasMore && (
          <div className="order-list-more">
            <Button variant="secondary" size="sm" disabled={isFetching} onClick={onLoadMore}>
              {isFetching ? 'Đang tải…' : `Xem thêm ${HISTORY_PAGE_SIZE} ${itemNoun}`}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
