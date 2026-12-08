import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/modules/auth/AuthContext';
import { getProfile } from '@/shared/api/managementApi';
import { getAllowedResourceType } from '@/modules/resources/resourcesApi';
import { Button, PageHeader, StatCard } from '@/shared/components/ui';
import { Wallet, ReceiptText, CircleX, Calculator, Calendar } from 'lucide-react';
import { reportsApi } from './reportsApi';
import { BarChartPanel, BranchChart, dateRange, DonutChart, formatDate, formatMoney, formatNumber, Freshness, RevenueBreakdownNotice, RevenueChart, sumRevenue } from './analyticsUi';

const DISPLAY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export function parseDisplayDate(text: string): string | null {
  const match = DISPLAY_DATE_RE.exec(text.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function openNativeDatePicker(input: HTMLInputElement | null) {
  if (!input) return;
  try {
    input.showPicker?.();
  } catch {
    input.focus();
  }
}

function DateInput({
  label,
  value,
  onChange,
}: Readonly<{
  label: string;
  value: string;
  onChange: (nextIsoDate: string) => void;
}>) {
  const [draft, setDraft] = useState<string | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const displayValue = draft ?? formatDate(value);

  function handleTextChange(raw: string) {
    setDraft(raw);
    const parsed = parseDisplayDate(raw);
    if (parsed) {
      onChange(parsed);
      setDraft(null);
    }
  }

  return (
    <div className="date-field">
      <input
        type="text"
        inputMode="numeric"
        className="input"
        aria-label={label}
        placeholder="dd/mm/yyyy"
        maxLength={10}
        value={displayValue}
        onChange={e => handleTextChange(e.target.value)}
        onBlur={() => setDraft(null)}
      />
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="date-field-native"
        value={value}
        onChange={e => {
          setDraft(null);
          if (e.target.value) onChange(e.target.value);
        }}
      />
      <button
        type="button"
        className="date-picker-btn"
        aria-label={`Chọn lịch ${label}`}
        onClick={() => openNativeDatePicker(pickerRef.current)}
      >
        <Calendar size={16} />
      </button>
    </div>
  );
}

type Tab = 'revenue' | 'products' | 'resources' | 'branches';
const tabs: { id: Tab; label: string }[] = [{ id: 'revenue', label: 'Doanh thu' }, { id: 'products', label: 'Sản phẩm' }, { id: 'resources', label: 'Bàn / phòng' }, { id: 'branches', label: 'So sánh chi nhánh' }];

export function LiveReportsPage() {
  const { session } = useAuth();
  const branch = session?.activeBranchId;
  const [range, setRange] = useState(() => dateRange('30'));
  const [tab, setTab] = useState<Tab>('revenue');
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const allowed = profile.data?.roles?.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  const valid = !!range.start && !!range.end && range.start <= range.end;
  const enabled = !!branch && allowed && valid;
  const industry = useQuery({ queryKey: ['allowed-resource-type', session?.tenantId], queryFn: getAllowedResourceType, enabled, retry: false });
  const revenue = useQuery({ queryKey: ['report-revenue', session?.tenantId, branch, range.start, range.end], queryFn: () => reportsApi.getDailyRevenue(branch!, range.start, range.end), enabled, retry: false });
  const products = useQuery({ queryKey: ['report-products', session?.tenantId, branch, range.start, range.end, 50], queryFn: () => reportsApi.getTopProducts(branch!, range.start, range.end, 50), enabled: enabled && tab === 'products', retry: false });
  const resources = useQuery({ queryKey: ['report-resources', session?.tenantId, branch, range.start, range.end], queryFn: () => reportsApi.getResourceUtilization(branch!, range.start, range.end), enabled: enabled && tab === 'resources' && industry.isSuccess && industry.data !== 'TABLE_FNB', retry: false });
  const branches = useQuery({ queryKey: ['report-branches', session?.tenantId, session?.username, range.start, range.end], queryFn: () => reportsApi.getBranchesSummary(range.start, range.end), enabled: enabled && tab === 'branches', retry: false });
  const totals = sumRevenue(revenue.data ?? []);
  return <div className="stack">
    <PageHeader title="Báo cáo & phân tích" description="Báo cáo tổng hợp của chi nhánh đang chọn." />
    {profile.isPending && <p>Đang kiểm tra quyền…</p>}
    {profile.isError && <p role="alert">Không kiểm tra được quyền. <Button variant="secondary" onClick={() => void profile.refetch()}>Thử lại</Button></p>}
    {profile.isSuccess && !allowed && <p className="panel p-6">Báo cáo dành cho chủ doanh nghiệp và quản lý chi nhánh.</p>}
    {allowed && !branch && <p className="panel p-6">Chọn chi nhánh để xem báo cáo.</p>}
    {allowed && branch && <>
      <section className="panel p-6 stack"><Freshness enabled={allowed} tenantId={session?.tenantId} /><div className="flex flex-wrap gap-2" aria-label="Khoảng thời gian nhanh">{([{ id: 'today', label: 'Hôm nay' }, { id: '7', label: '7 ngày' }, { id: '30', label: '30 ngày' }, { id: 'month', label: 'Tháng này' }] as const).map(item => { const selected = dateRange(item.id); const active = selected.start === range.start && selected.end === range.end; return <Button key={item.id} variant={active ? 'primary' : 'secondary'} aria-pressed={active} size="sm" onClick={() => setRange(selected)}>{item.label}</Button>; })}</div><div className="flex flex-wrap gap-3"><label className="field"><span className="label">Từ ngày</span><DateInput label="Từ ngày" value={range.start} onChange={start => setRange({ ...range, start })} /></label><label className="field"><span className="label">Đến ngày</span><DateInput label="Đến ngày" value={range.end} onChange={end => setRange({ ...range, end })} /></label></div>{!valid && <p role="alert">Chọn khoảng ngày hợp lệ.</p>}</section>
      {valid && <>
        {revenue.isPending && <p>Đang tải tổng quan báo cáo…</p>}
        {revenue.isError && <p className="panel p-6" role="alert">Không tải được doanh thu. <Button variant="secondary" size="sm" onClick={() => void revenue.refetch()}>Thử lại</Button></p>}
        {revenue.isSuccess && revenue.data.length > 0 && <div className="metric-grid dashboard-metrics"><StatCard icon={Wallet} label="Tổng doanh thu" value={formatMoney(totals.revenue)} /><StatCard icon={ReceiptText} label="Đơn hoàn tất" value={totals.completed} /><StatCard icon={CircleX} label="Đơn hủy" value={totals.cancelled} /><StatCard icon={Calculator} label="Giá trị đơn trung bình" value={totals.completed ? formatMoney(totals.revenue / totals.completed) : '—'} /></div>}
        <div role="tablist" aria-label="Loại báo cáo" className="flex flex-wrap gap-2">{tabs.filter(item => item.id !== 'resources' || !industry.isSuccess || industry.data !== 'TABLE_FNB').map(item => <button key={item.id} role="tab" aria-selected={tab === item.id} className={`button ${tab === item.id ? 'button-primary' : 'button-secondary'}`} onClick={() => setTab(item.id)}>{item.label}</button>)}</div>
        {tab === 'revenue' && <section className="panel p-6 stack"><h2 className="panel-title">Doanh thu theo ngày</h2>{revenue.isSuccess && (revenue.data.length ? <><RevenueChart rows={revenue.data} />{industry.isSuccess && industry.data !== 'TABLE_FNB' && totals.product + totals.time > 0 && <div><h3 className="panel-title">Cơ cấu doanh thu</h3><DonutChart currency rows={[{ name: 'Tiền món', value: totals.product }, { name: 'Tiền giờ', value: totals.time }]} /><RevenueBreakdownNotice total={totals.revenue} product={totals.product} time={totals.time} /></div>}<div className="table-wrap"><table className="data-table"><thead><tr><th>Ngày</th><th>Doanh thu</th><th>Đơn hoàn tất</th><th>Đơn hủy</th></tr></thead><tbody>{revenue.data.map(row => <tr key={row.date}><td>{formatDate(row.date)}</td><td>{formatMoney(Number(row.totalRevenue))}</td><td>{row.completedOrdersCount}</td><td>{row.cancelledOrdersCount}</td></tr>)}</tbody></table></div></> : <p>Chưa có số liệu trong khoảng ngày này.</p>)}</section>}
        {tab === 'products' && <section className="panel p-6 stack"><h2 className="panel-title">Sản phẩm bán chạy</h2><p className="muted text-sm">Tối đa 50 sản phẩm, xếp theo doanh thu.</p>{products.isPending && <p>Đang tải sản phẩm…</p>}{products.isError && <p role="alert">Không tải được sản phẩm. <Button variant="secondary" size="sm" onClick={() => void products.refetch()}>Thử lại</Button></p>}{products.isSuccess && (products.data.length ? <><BarChartPanel currency valueLabel="Doanh thu" rows={products.data.slice(0, 5).map(row => ({ name: row.productName, value: Number(row.totalRevenue) }))} /><div className="table-wrap"><table className="data-table"><thead><tr><th>Sản phẩm</th><th>Số lượng</th><th>Doanh thu</th></tr></thead><tbody>{products.data.map(row => <tr key={row.productId}><td>{row.productName}</td><td>{row.quantitySold}</td><td>{formatMoney(Number(row.totalRevenue))}</td></tr>)}</tbody></table></div></> : <p>Chưa có số liệu sản phẩm trong khoảng ngày này.</p>)}</section>}
        {tab === 'resources' && <section className="panel p-6 stack"><h2 className="panel-title">Sử dụng bàn / phòng</h2>{industry.isPending && <p>Đang xác định ngành…</p>}{industry.isError && <p role="alert">Không xác định được ngành. <Button variant="secondary" size="sm" onClick={() => void industry.refetch()}>Thử lại</Button></p>}{industry.isSuccess && industry.data === 'TABLE_FNB' && <p>Thời gian phiên không áp dụng cho ngành này.</p>}{industry.isSuccess && industry.data !== 'TABLE_FNB' && <>{resources.isPending && <p>Đang tải số liệu…</p>}{resources.isError && <p role="alert">Không tải được số liệu sử dụng. <Button variant="secondary" size="sm" onClick={() => void resources.refetch()}>Thử lại</Button></p>}{resources.isSuccess && (resources.data.length ? <><BarChartPanel valueLabel="Giờ sử dụng" rows={resources.data.map(row => ({ name: row.resourceName, value: Number(row.totalOccupiedHours) }))} /><div className="table-wrap"><table className="data-table"><thead><tr><th>Bàn / phòng</th><th>Giờ sử dụng</th><th>Tỷ lệ sử dụng</th><th>Số phiên</th></tr></thead><tbody>{resources.data.map(row => <tr key={row.resourceId}><td>{row.resourceName}</td><td>{formatNumber(Number(row.totalOccupiedHours))}</td><td>{formatNumber(Number(row.occupancyRatePercentage))}%</td><td>{row.sessionCount}</td></tr>)}</tbody></table></div></> : <p>Chưa có số liệu sử dụng trong khoảng ngày này.</p>)}</>}</section>}
        {tab === 'branches' && <section className="panel p-6 stack"><h2 className="panel-title">So sánh chi nhánh được cấp quyền</h2>{branches.isPending && <p>Đang tải chi nhánh…</p>}{branches.isError && <p role="alert">Không tải được số liệu chi nhánh. <Button variant="secondary" size="sm" onClick={() => void branches.refetch()}>Thử lại</Button></p>}{branches.isSuccess && (branches.data.length ? <><BranchChart rows={branches.data.map(row => ({ name: row.branchName, value: Number(row.totalRevenue) }))} /><div className="table-wrap"><table className="data-table"><thead><tr><th>Chi nhánh</th><th>Doanh thu</th><th>Đơn hoàn tất</th></tr></thead><tbody>{branches.data.map(row => <tr key={row.branchId}><td>{row.branchName}</td><td>{formatMoney(Number(row.totalRevenue))}</td><td>{row.completedOrdersCount}</td></tr>)}</tbody></table></div></> : <p>Chưa có chi nhánh trong báo cáo.</p>)}</section>}
      </>}
    </>}
  </div>;
}
