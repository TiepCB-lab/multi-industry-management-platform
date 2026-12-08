import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/modules/auth/AuthContext';
import { getProfile } from '@/shared/api/managementApi';
import { getAllowedResourceType } from '@/modules/resources/resourcesApi';
import { Button, PageHeader, StatCard } from '@/shared/components/ui';
import { Banknote, Calculator, Calendar, CircleX, CreditCard, Landmark, ReceiptText, Wallet } from 'lucide-react';
import { reportsApi, type BranchSummaryDto, type DailyRevenueDto, type PaymentMethodDailyRevenueDto, type ResourceUtilizationDto, type TopProductDto } from './reportsApi';
import { BarChartPanel, BranchChart, dateRange, DonutChart, formatDate, formatMoney, formatNumber, Freshness, PAYMENT_METHOD_COLORS, PaymentMethodsChart, RevenueBreakdownNotice, RevenueChart, sumPaymentMethods, sumRevenue } from './analyticsUi';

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

type Tab = 'revenue' | 'payment-methods' | 'products' | 'resources' | 'branches';
const tabs: { id: Tab; label: string }[] = [
  { id: 'revenue', label: 'Doanh thu' },
  { id: 'payment-methods', label: 'Chốt sổ thanh toán' },
  { id: 'products', label: 'Sản phẩm' },
  { id: 'resources', label: 'Bàn / phòng' },
  { id: 'branches', label: 'So sánh chi nhánh' },
];

function PaymentMethodsReportSection({
  isPending,
  isError,
  isSuccess,
  rows,
  onRetry,
}: Readonly<{
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  rows: PaymentMethodDailyRevenueDto[];
  onRetry: () => void;
}>) {
  const methodTotals = sumPaymentMethods(rows);
  const methodSlices = [
    { name: 'Tiền mặt', value: methodTotals.cashRevenue },
    { name: 'Chuyển khoản', value: methodTotals.transferRevenue },
    { name: 'Thẻ', value: methodTotals.cardRevenue },
  ];
  return (
    <section className="panel p-6 stack">
      <div>
        <h2 className="panel-title">Chốt sổ doanh thu theo hình thức thanh toán</h2>
        <p className="muted text-sm">Đọc trực tiếp thời gian thực từ giao dịch thanh toán thành công theo giờ Việt Nam (không phụ thuộc batch ETL).</p>
      </div>
      {isPending && <p>Đang tải số liệu chốt sổ…</p>}
      {isError && <p role="alert">Không tải được số liệu chốt sổ. <Button variant="secondary" size="sm" onClick={onRetry}>Thử lại</Button></p>}
      {isSuccess && rows.length === 0 && <p>Chưa có giao dịch thanh toán thành công trong khoảng ngày này.</p>}
      {isSuccess && rows.length > 0 && (
        <>
          <div className="metric-grid dashboard-metrics">
            <StatCard icon={Wallet} label="Tổng thực thu" value={formatMoney(methodTotals.totalRevenue)} detail={<span>{methodTotals.totalCount} giao dịch</span>} />
            <StatCard icon={Banknote} label="Tiền mặt" value={formatMoney(methodTotals.cashRevenue)} detail={<span>{methodTotals.cashCount} giao dịch</span>} />
            <StatCard icon={Landmark} tone="blue" label="Chuyển khoản" value={formatMoney(methodTotals.transferRevenue)} detail={<span>{methodTotals.transferCount} giao dịch</span>} />
            <StatCard icon={CreditCard} tone="amber" label="Thẻ" value={formatMoney(methodTotals.cardRevenue)} detail={<span>{methodTotals.cardCount} giao dịch</span>} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="panel-title">Doanh thu 3 hình thức theo ngày</h3>
              <PaymentMethodsChart rows={rows} />
            </div>
            <div className="min-w-0">
              <h3 className="panel-title">Tỷ trọng hình thức thanh toán</h3>
              <DonutChart currency rows={methodSlices} palette={PAYMENT_METHOD_COLORS} />
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th className="text-right">Tiền mặt</th>
                  <th className="text-right">Chuyển khoản</th>
                  <th className="text-right">Thẻ</th>
                  <th className="text-right">Tổng thực thu</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.date}>
                    <td>{formatDate(row.date)}</td>
                    <td className="text-right">{formatMoney(Number(row.cashRevenue))} ({row.cashCount})</td>
                    <td className="text-right">{formatMoney(Number(row.transferRevenue))} ({row.transferCount})</td>
                    <td className="text-right">{formatMoney(Number(row.cardRevenue))} ({row.cardCount})</td>
                    <td className="text-right"><strong>{formatMoney(Number(row.totalRevenue))}</strong> ({row.totalCount})</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function RevenueReportSection({
  isSuccess,
  rows,
  showBreakdown,
  totals,
}: Readonly<{
  isSuccess: boolean;
  rows: DailyRevenueDto[];
  showBreakdown: boolean;
  totals: ReturnType<typeof sumRevenue>;
}>) {
  return (
    <section className="panel p-6 stack">
      <h2 className="panel-title">Doanh thu theo ngày</h2>
      {isSuccess && rows.length === 0 && <p className="muted">Chưa có số liệu trong khoảng ngày này.</p>}
      {isSuccess && rows.length > 0 && (
        <>
          <RevenueChart rows={rows} />
          {showBreakdown && (
            <div>
              <h3 className="panel-title">Cơ cấu doanh thu</h3>
              <DonutChart currency rows={[{ name: 'Tiền món', value: totals.product }, { name: 'Tiền giờ', value: totals.time }]} />
              <RevenueBreakdownNotice total={totals.revenue} product={totals.product} time={totals.time} />
            </div>
          )}
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Ngày</th><th className="text-right">Doanh thu</th><th className="text-right">Đơn hoàn tất</th><th className="text-right">Đơn hủy</th></tr></thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.date}>
                    <td>{formatDate(row.date)}</td>
                    <td className="text-right">{formatMoney(Number(row.totalRevenue))}</td>
                    <td className="text-right">{row.completedOrdersCount}</td>
                    <td className="text-right">{row.cancelledOrdersCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function ProductsReportSection({
  isPending,
  isError,
  isSuccess,
  rows,
  onRetry,
}: Readonly<{
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  rows: TopProductDto[];
  onRetry: () => void;
}>) {
  return (
    <section className="panel p-6 stack">
      <h2 className="panel-title">Sản phẩm bán chạy</h2>
      <p className="muted text-sm">Tối đa 50 sản phẩm, xếp theo doanh thu.</p>
      {isPending && <p>Đang tải sản phẩm…</p>}
      {isError && <p role="alert">Không tải được sản phẩm. <Button variant="secondary" size="sm" onClick={onRetry}>Thử lại</Button></p>}
      {isSuccess && rows.length === 0 && <p className="muted">Chưa có số liệu sản phẩm trong khoảng ngày này.</p>}
      {isSuccess && rows.length > 0 && (
        <>
          <BarChartPanel currency valueLabel="Doanh thu" rows={rows.slice(0, 5).map(row => ({ name: row.productName, value: Number(row.totalRevenue) }))} />
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Sản phẩm</th><th className="text-right">Số lượng</th><th className="text-right">Doanh thu</th></tr></thead>
              <tbody>{rows.map(row => <tr key={row.productId}><td>{row.productName}</td><td className="text-right">{row.quantitySold}</td><td className="text-right">{formatMoney(Number(row.totalRevenue))}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function ResourcesReportSection({
  industryPending,
  industryError,
  industrySuccess,
  isFnb,
  isPending,
  isError,
  isSuccess,
  rows,
  onRetryIndustry,
  onRetryResources,
}: Readonly<{
  industryPending: boolean;
  industryError: boolean;
  industrySuccess: boolean;
  isFnb: boolean;
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  rows: ResourceUtilizationDto[];
  onRetryIndustry: () => void;
  onRetryResources: () => void;
}>) {
  return (
    <section className="panel p-6 stack">
      <h2 className="panel-title">Sử dụng bàn / phòng</h2>
      {industryPending && <p>Đang xác định ngành…</p>}
      {industryError && <p role="alert">Không xác định được ngành. <Button variant="secondary" size="sm" onClick={onRetryIndustry}>Thử lại</Button></p>}
      {industrySuccess && isFnb && <p>Thời gian phiên không áp dụng cho ngành này.</p>}
      {industrySuccess && !isFnb && (
        <>
          {isPending && <p>Đang tải số liệu…</p>}
          {isError && <p role="alert">Không tải được số liệu sử dụng. <Button variant="secondary" size="sm" onClick={onRetryResources}>Thử lại</Button></p>}
          {isSuccess && rows.length === 0 && <p className="muted">Chưa có số liệu sử dụng trong khoảng ngày này.</p>}
          {isSuccess && rows.length > 0 && (
            <>
              <BarChartPanel valueLabel="Giờ sử dụng" rows={rows.map(row => ({ name: row.resourceName, value: Number(row.totalOccupiedHours) }))} />
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Bàn / phòng</th><th className="text-right">Giờ sử dụng</th><th className="text-right">Tỷ lệ sử dụng</th><th className="text-right">Số phiên</th></tr></thead>
                  <tbody>{rows.map(row => <tr key={row.resourceId}><td>{row.resourceName}</td><td className="text-right">{formatNumber(Number(row.totalOccupiedHours))}</td><td className="text-right">{formatNumber(Number(row.occupancyRatePercentage))}%</td><td className="text-right">{row.sessionCount}</td></tr>)}</tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

function BranchesReportSection({
  isPending,
  isError,
  isSuccess,
  rows,
  onRetry,
}: Readonly<{
  isPending: boolean;
  isError: boolean;
  isSuccess: boolean;
  rows: BranchSummaryDto[];
  onRetry: () => void;
}>) {
  return (
    <section className="panel p-6 stack">
      <h2 className="panel-title">So sánh chi nhánh được cấp quyền</h2>
      {isPending && <p>Đang tải chi nhánh…</p>}
      {isError && <p role="alert">Không tải được số liệu chi nhánh. <Button variant="secondary" size="sm" onClick={onRetry}>Thử lại</Button></p>}
      {isSuccess && rows.length === 0 && <p className="muted">Chưa có chi nhánh trong báo cáo.</p>}
      {isSuccess && rows.length > 0 && (
        <>
          <BranchChart rows={rows.map(row => ({ name: row.branchName, value: Number(row.totalRevenue) }))} />
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Chi nhánh</th><th className="text-right">Doanh thu</th><th className="text-right">Đơn hoàn tất</th></tr></thead>
              <tbody>{rows.map(row => <tr key={row.branchId}><td>{row.branchName}</td><td className="text-right">{formatMoney(Number(row.totalRevenue))}</td><td className="text-right">{row.completedOrdersCount}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export function LiveReportsPage() {
  const { session } = useAuth();
  const branch = session?.activeBranchId ?? '';
  const [range, setRange] = useState(() => dateRange('30'));
  const [tab, setTab] = useState<Tab>('revenue');
  const profile = useQuery({ queryKey: ['profile', session?.tenantId, session?.username], queryFn: getProfile, enabled: !!session });
  const allowed = profile.data?.roles?.some(role => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  const valid = !!range.start && !!range.end && range.start <= range.end;
  const enabled = !!branch && allowed && valid;
  const industry = useQuery({ queryKey: ['allowed-resource-type', session?.tenantId], queryFn: getAllowedResourceType, enabled, retry: false });
  const revenue = useQuery({ queryKey: ['report-revenue', session?.tenantId, branch, range.start, range.end], queryFn: () => reportsApi.getDailyRevenue(branch, range.start, range.end), enabled, retry: false });
  const paymentMethods = useQuery({ queryKey: ['report-payment-methods', session?.tenantId, branch, range.start, range.end], queryFn: () => reportsApi.getDailyPaymentMethodRevenue(branch, range.start, range.end), enabled: enabled && tab === 'payment-methods', retry: false });
  const products = useQuery({ queryKey: ['report-products', session?.tenantId, branch, range.start, range.end, 50], queryFn: () => reportsApi.getTopProducts(branch, range.start, range.end, 50), enabled: enabled && tab === 'products', retry: false });
  const resources = useQuery({ queryKey: ['report-resources', session?.tenantId, branch, range.start, range.end], queryFn: () => reportsApi.getResourceUtilization(branch, range.start, range.end), enabled: enabled && tab === 'resources' && industry.isSuccess && industry.data !== 'TABLE_FNB', retry: false });
  const branches = useQuery({ queryKey: ['report-branches', session?.tenantId, session?.username, range.start, range.end], queryFn: () => reportsApi.getBranchesSummary(range.start, range.end), enabled: enabled && tab === 'branches', retry: false });
  const totals = sumRevenue(revenue.data ?? []);
  const showBreakdown = industry.isSuccess && industry.data !== 'TABLE_FNB' && totals.product + totals.time > 0;
  const visibleTabs = tabs.filter(item => item.id !== 'resources' || !industry.isSuccess || industry.data !== 'TABLE_FNB');

  return <div className="stack">
    <PageHeader title="Báo cáo & phân tích" description="Báo cáo tổng hợp của chi nhánh đang chọn." />
    {profile.isPending && <p>Đang kiểm tra quyền…</p>}
    {profile.isError && <p role="alert">Không kiểm tra được quyền. <Button variant="secondary" onClick={() => void profile.refetch()}>Thử lại</Button></p>}
    {profile.isSuccess && !allowed && <p className="panel p-6">Báo cáo dành cho chủ doanh nghiệp và quản lý chi nhánh.</p>}
    {allowed && !branch && <p className="panel p-6">Chọn chi nhánh để xem báo cáo.</p>}
    {allowed && branch && <>
      <section className="panel p-6 stack">
        <Freshness enabled={allowed} tenantId={session?.tenantId} />
        <div className="flex flex-wrap gap-2" aria-label="Khoảng thời gian nhanh">
          {([{ id: 'today', label: 'Hôm nay' }, { id: '7', label: '7 ngày' }, { id: '30', label: '30 ngày' }, { id: 'month', label: 'Tháng này' }] as const).map(item => {
            const selected = dateRange(item.id);
            const active = selected.start === range.start && selected.end === range.end;
            return <Button key={item.id} variant={active ? 'primary' : 'secondary'} aria-pressed={active} size="sm" onClick={() => setRange(selected)}>{item.label}</Button>;
          })}
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="field"><span className="label">Từ ngày</span><DateInput label="Từ ngày" value={range.start} onChange={start => setRange({ ...range, start })} /></label>
          <label className="field"><span className="label">Đến ngày</span><DateInput label="Đến ngày" value={range.end} onChange={end => setRange({ ...range, end })} /></label>
        </div>
        {!valid && <p role="alert">Chọn khoảng ngày hợp lệ.</p>}
      </section>
      {valid && <>
        {revenue.isPending && <p>Đang tải tổng quan báo cáo…</p>}
        {revenue.isError && <p className="panel p-6" role="alert">Không tải được doanh thu. <Button variant="secondary" size="sm" onClick={() => void revenue.refetch()}>Thử lại</Button></p>}
        {revenue.isSuccess && revenue.data.length > 0 && (
          <div className="metric-grid dashboard-metrics">
            <StatCard icon={Wallet} label="Tổng doanh thu" value={formatMoney(totals.revenue)} />
            <StatCard icon={ReceiptText} tone="blue" label="Đơn hoàn tất" value={totals.completed} />
            <StatCard icon={CircleX} tone="red" label="Đơn hủy" value={totals.cancelled} />
            <StatCard icon={Calculator} tone="amber" label="Giá trị đơn trung bình" value={totals.completed ? formatMoney(totals.revenue / totals.completed) : '—'} />
          </div>
        )}
        <div role="tablist" aria-label="Loại báo cáo" className="tabs">
          {visibleTabs.map(item => <button type="button" key={item.id} role="tab" aria-selected={tab === item.id} className={`tab ${tab === item.id ? 'active' : ''}`} onClick={() => setTab(item.id)}>{item.label}</button>)}
        </div>
        {tab === 'revenue' && <RevenueReportSection isSuccess={revenue.isSuccess} rows={revenue.data ?? []} showBreakdown={showBreakdown} totals={totals} />}
        {tab === 'payment-methods' && <PaymentMethodsReportSection isPending={paymentMethods.isPending} isError={paymentMethods.isError} isSuccess={paymentMethods.isSuccess} rows={paymentMethods.data ?? []} onRetry={() => void paymentMethods.refetch()} />}
        {tab === 'products' && <ProductsReportSection isPending={products.isPending} isError={products.isError} isSuccess={products.isSuccess} rows={products.data ?? []} onRetry={() => void products.refetch()} />}
        {tab === 'resources' && <ResourcesReportSection industryPending={industry.isPending} industryError={industry.isError} industrySuccess={industry.isSuccess} isFnb={industry.data === 'TABLE_FNB'} isPending={resources.isPending} isError={resources.isError} isSuccess={resources.isSuccess} rows={resources.data ?? []} onRetryIndustry={() => void industry.refetch()} onRetryResources={() => void resources.refetch()} />}
        {tab === 'branches' && <BranchesReportSection isPending={branches.isPending} isError={branches.isError} isSuccess={branches.isSuccess} rows={branches.data ?? []} onRetry={() => void branches.refetch()} />}
      </>}
    </>}
  </div>;
}
