import { useEffect, useMemo, useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  Database,
  Download,
  Info,
  ReceiptText,
  Timer,
  TrendingUp,
  RefreshCw,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Layers,
} from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { getBranches, getProfile } from '@/shared/api/managementApi';
import { Badge, Button, EmptyState, PageHeader, StatCard } from '@/shared/components/ui';
import { money } from '@/shared/store/workspace';
import {
  reportsApi,
  type DailyRevenueDto,
  type TopProductDto,
  type ResourceUtilizationDto,
  type LatestBatchInfoDto,
  type BranchSummaryDto,
} from './reportsApi';

const dateLabel = (date: Date) => date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function compact(value: number): string {
  if (value >= 1_000_000) {
    return `${Number((value / 1_000_000).toFixed(1))}tr`;
  }
  if (value >= 1_000) {
    return `${Number((value / 1_000).toFixed(0))}k`;
  }
  return String(Math.round(value));
}

const number = (value: number) => value.toLocaleString('vi-VN');

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function percentageChange(current: number, previous: number): string {
  if (!previous) {
    return current ? 'Chưa có kỳ trước để so sánh' : 'Không thay đổi so với kỳ trước';
  }
  const percentage = ((current - previous) / previous) * 100;
  const sign = percentage >= 0 ? '+' : '';
  const formatted = percentage.toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  return `${sign}${formatted}% so với kỳ trước`;
}

function getBatchBadgeTone(status?: string): 'green' | 'amber' | 'red' | 'neutral' {
  if (status === 'SUCCESS') return 'green';
  if (status === 'RUNNING') return 'amber';
  if (status) return 'red';
  return 'neutral';
}

function calculateYScale(chartMax: number): number {
  const step = chartMax > 5_000_000 ? 1_000_000 : 100_000;
  return Math.ceil(chartMax / step) * step;
}

interface DailyAggregated {
  date: Date;
  key: string;
  revenue: number;
  productRevenue: number;
  timeServiceRevenue: number;
  count: number;
  cancelledCount: number;
  comparison: number;
}

interface RevenueSegment {
  name: string;
  total: number;
  share: number;
  offset: number;
  color: string;
}

function calculateAverage(amount: number, count: number): number {
  if (!count) return 0;
  return Math.round(amount / count);
}

// ---------------------------------------------------------
// Sub-components: Tách nhỏ để giảm Cognitive Complexity
// ---------------------------------------------------------

interface BatchStatusBadgeProps {
  readonly batchInfo: LatestBatchInfoDto | null;
}

function BatchStatusBadge({ batchInfo }: Readonly<BatchStatusBadgeProps>) {
  if (!batchInfo) {
    return (
      <Badge tone="neutral">
        <Database size={13} /> Data Mart: Chờ đồng bộ ETL
      </Badge>
    );
  }

  const tone = getBatchBadgeTone(batchInfo.status);
  const formattedTime = batchInfo.completedAt
    ? `Cập nhật ${new Date(batchInfo.completedAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      })}`
    : batchInfo.status;

  return (
    <Badge tone={tone}>
      <Database size={13} /> Data Mart: {formattedTime}
      {batchInfo.recordsLoaded !== null && batchInfo.recordsLoaded !== undefined && (
        <span className="ml-1 opacity-80">({number(batchInfo.recordsLoaded)} bản ghi)</span>
      )}
    </Badge>
  );
}

interface MetricCardsGridProps {
  readonly total: number;
  readonly previousTotal: number;
  readonly totalCount: number;
  readonly previousCount: number;
  readonly occupancy: number;
  readonly hasUtilization: boolean;
}

function MetricCardsGrid({
  total,
  previousTotal,
  totalCount,
  previousCount,
  occupancy,
  hasUtilization,
}: Readonly<MetricCardsGridProps>) {
  return (
    <div className="metric-grid">
      <StatCard
        label="Doanh thu đã đối soát"
        value={money(total)}
        detail={percentageChange(total, previousTotal)}
        icon={CircleDollarSign}
        tone="green"
      />
      <StatCard
        label="Đơn hàng hoàn tất"
        value={number(totalCount)}
        detail={percentageChange(totalCount, previousCount)}
        icon={ReceiptText}
        tone="blue"
      />
      <StatCard
        label="Giá trị đơn trung bình"
        value={money(calculateAverage(total, totalCount))}
        detail="Doanh thu / số đơn hoàn tất"
        icon={TrendingUp}
        tone="amber"
      />
      <StatCard
        label="Sử dụng tài nguyên tính giờ"
        value={hasUtilization ? `${occupancy.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—'}
        detail="Tỷ lệ khai thác bàn/phòng trong ngày"
        icon={Timer}
      />
    </div>
  );
}

interface RevenueTrendChartProps {
  readonly daily: readonly DailyAggregated[];
  readonly chartMax: number;
  readonly days: number;
  readonly selectedIndex: number;
  readonly onHoverIndex: (index: number) => void;
  readonly branchName: string;
  readonly comparedBranch?: { readonly id: string; readonly name: string };
  readonly allBranches: readonly { readonly id: string; readonly name: string }[];
  readonly currentBranchId: string;
  readonly comparisonId: string;
  readonly onSelectComparison: (id: string) => void;
  readonly totalRevenue: number;
}

function RevenueTrendChart({
  daily,
  chartMax,
  days,
  selectedIndex,
  onHoverIndex,
  branchName,
  comparedBranch,
  allBranches,
  currentBranchId,
  comparisonId,
  onSelectComparison,
  totalRevenue,
}: Readonly<RevenueTrendChartProps>) {
  const yMax = calculateYScale(chartMax);
  const chart = { left: 62, right: 802, top: 22, bottom: 236 };
  const getX = (index: number) => chart.left + (index / (daily.length - 1 || 1)) * (chart.right - chart.left);
  const getY = (value: number) => chart.bottom - (value / (yMax || 1)) * (chart.bottom - chart.top);
  const points = daily.map((day, index) => `${getX(index)},${getY(day.revenue)}`).join(' ');
  const selectedDay = daily[selectedIndex] ?? daily[0];

  return (
    <section className="panel min-w-0 overflow-hidden">
      <div className="panel-header flex-wrap gap-3">
        <div>
          <h2 className="panel-title">Xu hướng doanh thu (Data Mart)</h2>
          <p className="muted mt-1 text-xs">Tổng hợp theo ngày từ fact_daily_revenue</p>
        </div>
        <label className="inline gap-2 text-xs text-slate-500">
          <span>So sánh</span>
          <select
            className="select max-w-48"
            aria-label="Chi nhánh so sánh"
            value={comparisonId}
            onChange={(event) => onSelectComparison(event.target.value)}
          >
            <option value="">Không so sánh</option>
            {allBranches
              .filter((item) => item.id !== currentBranchId)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-4">
        <div>
          <p className="text-xs text-slate-500">Ngày {selectedDay?.date?.toLocaleDateString('vi-VN')}</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-800">
            {money(selectedDay?.revenue ?? 0)}{' '}
            <span className="ml-2 text-xs font-normal tracking-normal text-slate-400">
              {selectedDay?.count ?? 0} đơn
            </span>
          </p>
        </div>
        <div className="flex flex-col gap-1.5 text-xs text-slate-500">
          <span className="inline gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            {branchName}
          </span>
          {comparedBranch && (
            <span className="inline gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-400" />
              {comparedBranch.name} · {money(selectedDay?.comparison ?? 0)}
            </span>
          )}
        </div>
      </div>

      <div className="px-2 pb-1 pt-4 sm:px-4">
        <svg
          viewBox="0 0 830 275"
          className="report-chart w-full overflow-visible"
          role="img"
          aria-label={`Biểu đồ doanh thu ${days} ngày của ${branchName}. Tổng ${money(totalRevenue)}.`}
        >
          <defs>
            <linearGradient id="report-revenue-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#168b77" stopOpacity=".2" />
              <stop offset="100%" stopColor="#168b77" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((tick) => (
            <g key={tick}>
              <line
                x1={chart.left}
                x2={chart.right}
                y1={getY((yMax * tick) / 4)}
                y2={getY((yMax * tick) / 4)}
                stroke="#e7ecf0"
                strokeDasharray="4 5"
              />
              <text
                x={chart.left - 12}
                y={getY((yMax * tick) / 4) + 4}
                textAnchor="end"
                fontSize="11"
                fill="#64776b"
              >
                {compact((yMax * tick) / 4)}
              </text>
            </g>
          ))}
          <polygon
            points={`${chart.left},${chart.bottom} ${points} ${chart.right},${chart.bottom}`}
            fill="url(#report-revenue-fill)"
          />
          {comparedBranch && (
            <polyline
              points={daily.map((day, index) => `${getX(index)},${getY(day.comparison)}`).join(' ')}
              fill="none"
              stroke="#6ba6e8"
              strokeWidth="2"
              strokeDasharray="5 5"
              strokeLinejoin="round"
            />
          )}
          <polyline
            points={points}
            fill="none"
            stroke="#168b77"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <line
            x1={getX(selectedIndex)}
            x2={getX(selectedIndex)}
            y1={chart.top}
            y2={chart.bottom}
            stroke="#168b77"
            strokeOpacity=".25"
            strokeDasharray="4 4"
          />
          <circle
            cx={getX(selectedIndex)}
            cy={getY(selectedDay?.revenue ?? 0)}
            r="5"
            fill="#168b77"
            stroke="white"
            strokeWidth="3"
          />
          {daily.map((day, index) => (
            <g key={day.key}>
              {(days <= 7 || index % Math.ceil(days / 7) === 0 || index === days - 1) && (
                <text x={getX(index)} y={262} textAnchor="middle" fontSize="11" fill="#94a3b8">
                  {dateLabel(day.date)}
                </text>
              )}
              <rect
                x={Math.max(chart.left, getX(index) - (chart.right - chart.left) / (days - 1) / 2)}
                y={chart.top}
                width={
                  Math.min(chart.right, getX(index) + (chart.right - chart.left) / (days - 1) / 2) -
                  Math.max(chart.left, getX(index) - (chart.right - chart.left) / (days - 1) / 2)
                }
                height={chart.bottom - chart.top}
                fill="transparent"
                onMouseEnter={() => onHoverIndex(index)}
                onFocus={() => onHoverIndex(index)}
                onClick={() => onHoverIndex(index)}
                tabIndex={0}
                role="button"
                aria-label={`${dateLabel(day.date)}: ${money(day.revenue)}, ${day.count} đơn`}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onHoverIndex(index);
                  }
                }}
                className="cursor-crosshair focus:outline-emerald-400"
              />
            </g>
          ))}
        </svg>
      </div>
      <div className="flex items-center gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
        <Info size={14} className="shrink-0 text-slate-400" />
        Dữ liệu được nạp vào Fact table sau khi chạy mẻ ETL và đối soát thành công.
      </div>
    </section>
  );
}

interface RevenueStructureDonutProps {
  readonly segments: readonly RevenueSegment[];
  readonly totalRevenue: number;
}

function RevenueStructureDonut({ segments, totalRevenue }: Readonly<RevenueStructureDonutProps>) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Cơ cấu doanh thu</h2>
          <p className="muted mt-1 text-xs">Tỷ trọng F&B và Cước giờ</p>
        </div>
      </div>
      <div className="flex justify-center py-6">
        <div
          className="relative flex h-40 w-40 items-center justify-center"
          role="img"
          aria-label={segments.map((s) => `${s.name}: ${money(s.total)}`).join(', ')}
        >
          <svg viewBox="0 0 160 160" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <circle cx="80" cy="80" r="69" fill="none" stroke="#edf1ee" strokeWidth="14" />
            {segments
              .filter((s) => s.total > 0)
              .map((s) => (
                <circle
                  key={s.name}
                  cx="80"
                  cy="80"
                  r="69"
                  fill="none"
                  stroke={s.color}
                  strokeWidth="14"
                  strokeDasharray={`${s.share * 433.54} ${433.54}`}
                  strokeDashoffset={-s.offset * 433.54}
                  transform="rotate(-90 80 80)"
                />
              ))}
          </svg>
          <div className="relative z-10 flex h-[122px] w-[122px] flex-col items-center justify-center rounded-full bg-white text-center">
            <span className="text-2xl font-bold tracking-tight text-slate-800">{compact(totalRevenue)}</span>
            <span className="mt-1 text-[11px] text-slate-400">tổng doanh thu</span>
          </div>
        </div>
      </div>
      <div className="space-y-4 px-5 pb-6">
        {segments.map((segment) => {
          const ratio = totalRevenue ? Math.round((segment.total / totalRevenue) * 100) : 0;
          return (
            <div key={segment.name} className="flex items-center justify-between gap-3 text-xs">
              <div>
                <span className="inline gap-2 text-slate-600">
                  <span className="h-2 w-2 rounded-full" style={{ background: segment.color }} />
                  {segment.name}
                </span>
              </div>
              <span className="text-right font-medium text-slate-700">
                {money(segment.total)}
                <span className="ml-2 inline-block min-w-9 text-slate-400">{ratio}%</span>
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface TopProductsTableProps {
  readonly products: readonly TopProductDto[];
}

function TopProductsTable({ products }: Readonly<TopProductsTableProps>) {
  return (
    <section className="panel overflow-hidden">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Sản phẩm bán chạy nhất</h2>
          <p className="muted mt-1 text-xs">Truy vấn từ fact_product_sales_daily</p>
        </div>
        <span className="rounded-lg bg-amber-50 p-2 text-amber-600">
          <BarChart3 size={18} />
        </span>
      </div>
      {products.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th className="text-right">Mã</th>
                <th className="text-right">Số lượng</th>
                <th className="text-right">Doanh thu</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product, index) => (
                <tr key={product.productId}>
                  <td>
                    <div className="inline gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                          index === 0 ? 'bg-amber-50 text-amber-600' : 'bg-slate-50 text-slate-400'
                        }`}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="cell-main">{product.productName}</span>
                    </div>
                  </td>
                  <td className="text-right text-xs font-mono text-slate-400">{product.productCode}</td>
                  <td className="text-right text-slate-600 font-medium">{number(product.quantitySold)}</td>
                  <td className="text-right font-semibold text-slate-700">{money(product.totalRevenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title="Chưa có sản phẩm bán ra"
          description="Các món F&B được nạp qua mẻ ETL sẽ được tổng hợp tự động tại đây."
        />
      )}
    </section>
  );
}

interface ResourceUtilizationListProps {
  readonly utilization: readonly ResourceUtilizationDto[];
}

function ResourceUtilizationList({ utilization }: Readonly<ResourceUtilizationListProps>) {
  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Hiệu suất bàn & phòng tính giờ</h2>
          <p className="muted mt-1 text-xs">Truy vấn từ fact_resource_utilization</p>
        </div>
        <span className="rounded-lg bg-teal-50 p-2 text-teal-600">
          <Timer size={18} />
        </span>
      </div>
      {utilization.length ? (
        <div className="space-y-4 px-5 py-5">
          {utilization.slice(0, 6).map((res) => {
            const occ = Number(res.occupancyRatePercentage);
            const hours = Number(res.totalOccupiedHours).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
            return (
              <div key={res.resourceId}>
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700">
                    {res.resourceName}
                    <span className="ml-2 font-normal text-slate-400">
                      {hours} giờ ({res.sessionCount} phiên)
                    </span>
                  </span>
                  <span className="font-semibold text-slate-600">
                    {occ.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-teal-500"
                    style={{ width: `${Math.min(100, Math.max(0, occ))}%` }}
                  />
                </div>
              </div>
            );
          })}
          <p className="flex gap-2 pt-1 text-[11px] leading-relaxed text-slate-400">
            <Info size={13} className="mt-0.5 shrink-0" />
            Hiệu suất tính bằng: tổng giờ có khách (total_occupied_hours) / giờ hoạt động khả dụng (total_available_hours).
          </p>
        </div>
      ) : (
        <EmptyState
          title="Chưa có dữ liệu hiệu suất"
          description="Báo cáo dành cho bàn bi-a và phòng karaoke sau khi hoàn tất các phiên sử dụng."
        />
      )}
    </section>
  );
}

interface BranchComparisonTableProps {
  readonly branches: readonly BranchSummaryDto[];
  readonly currentBranchId: string;
  readonly days: number;
}

function BranchComparisonTable({ branches, currentBranchId, days }: Readonly<BranchComparisonTableProps>) {
  const topRevenue = Number(branches[0]?.totalRevenue || 0);

  return (
    <section className="panel overflow-hidden">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">So sánh các chi nhánh trong hệ thống</h2>
          <p className="muted mt-1 text-xs">Doanh thu tổng hợp theo {days} ngày gần nhất</p>
        </div>
        <Badge tone="neutral">
          <Layers size={13} /> {branches.length} chi nhánh
        </Badge>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Chi nhánh</th>
              <th>Tỷ trọng doanh thu</th>
              <th className="text-right">Đơn hoàn tất</th>
              <th className="text-right">Giá trị đơn TB</th>
              <th className="text-right">Doanh thu</th>
            </tr>
          </thead>
          <tbody>
            {branches.map((item) => {
              const currentRev = Number(item.totalRevenue);
              const orderCount = Number(item.completedOrdersCount);
              const barWidth = topRevenue > 0 ? `${Math.min(100, (currentRev / topRevenue) * 100)}%` : '0%';
              const avgValue = calculateAverage(currentRev, orderCount);

              return (
                <tr key={item.branchId} className={item.branchId === currentBranchId ? 'bg-emerald-50/30' : ''}>
                  <td>
                    <span className="cell-main">{item.branchName}</span>
                    {item.branchId === currentBranchId && <span className="cell-sub">Đang xem</span>}
                  </td>
                  <td>
                    <div className="h-1.5 w-full min-w-20 max-w-48 rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${item.branchId === currentBranchId ? 'bg-teal-500' : 'bg-blue-300'}`}
                        style={{ width: barWidth }}
                      />
                    </div>
                  </td>
                  <td className="text-right text-slate-600 font-medium">{number(orderCount)}</td>
                  <td className="text-right text-slate-500">{money(avgValue)}</td>
                  <td className="text-right font-semibold text-slate-700">{money(currentRev)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------------------------------------------------------
// Component chính: ReportsPage
// ---------------------------------------------------------

export function ReportsPage() {
  const { session } = useAuth();
  const profile = useQuery({
    queryKey: ['profile', session?.tenantId, session?.username],
    queryFn: getProfile,
    enabled: !!session,
  });
  const canView = profile.data?.roles?.some((role) => ['ROLE_BUSINESS_OWNER', 'ROLE_BRANCH_MANAGER'].includes(role)) ?? false;
  const branchId = session?.activeBranchId ?? '';
  const branchesQuery = useQuery({
    queryKey: ['branches', session?.tenantId],
    queryFn: getBranches,
    enabled: !!session && canView,
  });
  const accessibleBranches = useMemo(() => {
    const allowedIds = new Set(session?.branchIds ?? []);
    const list = branchesQuery.data ?? [];
    return allowedIds.size > 0 ? list.filter((item) => allowedIds.has(item.id)) : list;
  }, [branchesQuery.data, session?.branchIds]);
  const currentBranch = accessibleBranches.find((item) => item.id === branchId);
  const branchName = currentBranch?.name ?? (branchId ? `Chi nhánh (${branchId.slice(0, 8)})` : 'Chi nhánh hiện tại');

  const [days, setDays] = useState(7);
  const [comparisonId, setComparisonId] = useState('');
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Trạng thái dữ liệu từ API Data Mart
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dailyData, setDailyData] = useState<DailyRevenueDto[]>([]);
  const [previousDailyData, setPreviousDailyData] = useState<DailyRevenueDto[]>([]);
  const [comparisonDailyData, setComparisonDailyData] = useState<DailyRevenueDto[]>([]);
  const [topProducts, setTopProducts] = useState<TopProductDto[]>([]);
  const [utilization, setUtilization] = useState<ResourceUtilizationDto[]>([]);
  const [branchesSummary, setBranchesSummary] = useState<BranchSummaryDto[]>([]);
  const [batchInfo, setBatchInfo] = useState<LatestBatchInfoDto | null>(null);

  const comparedBranch = accessibleBranches.find((item) => item.id === comparisonId && item.id !== branchId);

  useEffect(() => {
    if (comparisonId && (comparisonId === branchId || !accessibleBranches.some((item) => item.id === comparisonId))) {
      setComparisonId('');
    }
  }, [accessibleBranches, branchId, comparisonId]);

  // Tính toán các mốc ngày (UTC/local)
  const dateRanges = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startObj = new Date(today);
    startObj.setDate(startObj.getDate() - days + 1);

    const prevEndObj = new Date(startObj);
    prevEndObj.setDate(prevEndObj.getDate() - 1);
    const prevStartObj = new Date(prevEndObj);
    prevStartObj.setDate(prevStartObj.getDate() - days + 1);

    return {
      today,
      startDate: dateKey(startObj),
      endDate: dateKey(today),
      prevStartDate: dateKey(prevStartObj),
      prevEndDate: dateKey(prevEndObj),
      startObj,
    };
  }, [days]);

  // Tải dữ liệu từ Data Mart qua REST API
  const loadReports = useCallback(
    async (isManualRefresh = false) => {
      if (!canView || !branchId) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const { startDate, endDate, prevStartDate, prevEndDate } = dateRanges;

        const [
          dailyRes,
          prevDailyRes,
          compRes,
          productsRes,
          utilRes,
          batchRes,
          branchesRes,
        ] = await Promise.all([
          reportsApi.getDailyRevenue(branchId, startDate, endDate),
          reportsApi.getDailyRevenue(branchId, prevStartDate, prevEndDate),
          comparisonId
            ? reportsApi.getDailyRevenue(comparisonId, startDate, endDate).catch(() => [])
            : Promise.resolve([]),
          reportsApi.getTopProducts(branchId, startDate, endDate, 5),
          reportsApi.getResourceUtilization(branchId, startDate, endDate),
          reportsApi.getLatestBatchInfo(),
          reportsApi.getBranchesSummary(startDate, endDate).catch(() => []),
        ]);

        setDailyData(dailyRes);
        setPreviousDailyData(prevDailyRes);
        setComparisonDailyData(compRes);
        setTopProducts(productsRes);
        setUtilization(utilRes);
        setBatchInfo(batchRes);
        setBranchesSummary(branchesRes);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Lỗi không xác định khi kết nối API báo cáo';
        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [branchId, canView, comparisonId, dateRanges]
  );

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  // Xử lý dữ liệu hiển thị biểu đồ và tổng hợp
  const report = useMemo(() => {
    const { startObj } = dateRanges;

    // Chuẩn hóa chuỗi ngày đầy đủ cho biểu đồ
    const daily: DailyAggregated[] = Array.from({ length: days }, (_, index) => {
      const date = new Date(startObj);
      date.setDate(date.getDate() + index);
      const key = dateKey(date);

      const found = dailyData.find((d) => d.date === key);
      const compFound = comparisonDailyData.find((d) => d.date === key);

      return {
        date,
        key,
        revenue: found ? Number(found.totalRevenue) : 0,
        productRevenue: found ? Number(found.productRevenue) : 0,
        timeServiceRevenue: found ? Number(found.timeServiceRevenue) : 0,
        count: found ? Number(found.completedOrdersCount) : 0,
        cancelledCount: found ? Number(found.cancelledOrdersCount) : 0,
        comparison: compFound ? Number(compFound.totalRevenue) : 0,
      };
    });

    const total = daily.reduce((sum, d) => sum + d.revenue, 0);
    const totalCount = daily.reduce((sum, d) => sum + d.count, 0);
    const totalProduct = daily.reduce((sum, d) => sum + d.productRevenue, 0);
    const totalTimeService = daily.reduce((sum, d) => sum + d.timeServiceRevenue, 0);

    const previousTotal = previousDailyData.reduce((sum, d) => sum + Number(d.totalRevenue), 0);
    const previousCount = previousDailyData.reduce((sum, d) => sum + Number(d.completedOrdersCount), 0);

    // Tỷ lệ chiếm dụng tài nguyên bình quân
    const occupancy = utilization.length
      ? utilization.reduce((sum, u) => sum + Number(u.occupancyRatePercentage), 0) / utilization.length
      : 0;

    // So sánh chi nhánh: ghép giữa nhánh hiện tại và danh sách từ API
    const fallbackBranches: BranchSummaryDto[] = accessibleBranches.map((b) => ({
      branchId: b.id,
      branchName: b.name,
      totalRevenue: b.id === branchId ? total : 0,
      completedOrdersCount: b.id === branchId ? totalCount : 0,
    }));

    const sourceBranches = branchesSummary.length > 0 ? branchesSummary : fallbackBranches;
    const branches = [...sourceBranches].sort((a, b) => Number(b.totalRevenue) - Number(a.totalRevenue));

    return {
      start: startObj,
      daily,
      total,
      totalCount,
      totalProduct,
      totalTimeService,
      previousTotal,
      previousCount,
      occupancy,
      branches,
    };
  }, [dateRanges, days, dailyData, comparisonDailyData, previousDailyData, utilization, branchesSummary, accessibleBranches, branchId]);

  // Cấu hình biểu đồ SVG doanh thu
  const chartMax = useMemo(() => {
    return Math.max(100_000, ...report.daily.flatMap((day) => [day.revenue, comparedBranch ? day.comparison : 0]));
  }, [report.daily, comparedBranch]);

  const selectedIndex = Math.min(hoveredDay ?? report.daily.length - 1, report.daily.length - 1);

  // Cơ cấu doanh thu: F&B vs Cước giờ
  const revenueSegments = useMemo<RevenueSegment[]>(() => {
    const total = report.total || 1;
    const shareProduct = report.totalProduct / total;
    const shareTime = report.totalTimeService / total;
    const shareOther = Math.max(0, 1 - shareProduct - shareTime);

    const segments: RevenueSegment[] = [
      { name: 'Món ăn & Đồ uống (F&B)', total: report.totalProduct, share: shareProduct, offset: 0, color: '#168b77' },
      { name: 'Cước giờ bàn & phòng', total: report.totalTimeService, share: shareTime, offset: shareProduct, color: '#6ba6e8' },
    ];

    if (shareOther > 0.001) {
      segments.push({
        name: 'Thu khác / Điều chỉnh',
        total: report.total - report.totalProduct - report.totalTimeService,
        share: shareOther,
        offset: shareProduct + shareTime,
        color: '#e8b05b',
      });
    }

    return segments;
  }, [report.total, report.totalProduct, report.totalTimeService]);

  // Xuất file CSV báo cáo từ Data Mart
  function exportReport() {
    const lastEtlTime = batchInfo?.completedAt
      ? new Date(batchInfo.completedAt).toLocaleString('vi-VN')
      : 'Chưa có mẻ hoàn tất';

    const rows: (string | number)[][] = [
      ['Chi nhánh', branchName],
      ['Nguồn dữ liệu', 'Data Mart (Schema: analytics) — Nạp từ Python Batch ETL'],
      ['Khoảng thời gian', `${dateRanges.startDate} đến ${dateRanges.endDate}`],
      ['Mẻ ETL gần nhất', lastEtlTime],
      ['Trạng thái mẻ ETL', batchInfo?.status ?? 'Chưa chạy'],
      [],
      [
        'Ngày',
        'Số đơn hoàn tất',
        'Doanh thu món F&B (VND)',
        'Doanh thu cước giờ (VND)',
        'Tổng doanh thu (VND)',
        ...(comparedBranch ? [`Doanh thu ${comparedBranch.name} (VND)`] : []),
      ],
      ...report.daily.map((day) => [
        day.date.toLocaleDateString('vi-VN'),
        day.count,
        day.productRevenue,
        day.timeServiceRevenue,
        day.revenue,
        ...(comparedBranch ? [day.comparison] : []),
      ]),
      [
        'Tổng cộng',
        report.totalCount,
        report.totalProduct,
        report.totalTimeService,
        report.total,
        ...(comparedBranch ? [report.daily.reduce((sum, day) => sum + day.comparison, 0)] : []),
      ],
    ];

    const blob = new Blob(['\uFEFF', rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `data-mart-bao-cao-${branchName.replace(/\s+/g, '_')}-${dateRanges.startDate}-${dateRanges.endDate}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    setExportNotice('Đã xuất báo cáo CSV từ Data Mart thành công.');
  }

  const headerDescription =
    canView && branchId
      ? `Truy vấn trực tiếp từ schema analytics để theo dõi doanh thu và hiệu quả vận hành tại ${branchName}.`
      : 'Truy vấn trực tiếp từ schema analytics để theo dõi doanh thu và hiệu quả vận hành của chi nhánh.';

  const renderReportContent = () => {
    if (loading) {
      return (
        <div className="panel flex min-h-64 items-center justify-center p-12 text-slate-400">
          <div className="flex flex-col items-center gap-3">
            <Loader2 size={32} className="animate-spin text-emerald-600" />
            <p className="text-sm font-medium text-slate-600">Đang truy vấn số liệu phân tích từ Data Mart...</p>
            <p className="text-xs text-slate-400">Schema analytics · Read-only cách ly OLTP</p>
          </div>
        </div>
      );
    }

    const periodTrendIcon =
      report.total >= report.previousTotal ? (
        <ArrowUpRight size={14} className="text-emerald-500" />
      ) : (
        <ArrowDownRight size={14} className="text-amber-500" />
      );

    return (
      <>
        <MetricCardsGrid
          total={report.total}
          previousTotal={report.previousTotal}
          totalCount={report.totalCount}
          previousCount={report.previousCount}
          occupancy={report.occupancy}
          hasUtilization={utilization.length > 0}
        />

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <RevenueTrendChart
            daily={report.daily}
            chartMax={chartMax}
            days={days}
            selectedIndex={selectedIndex}
            onHoverIndex={setHoveredDay}
            branchName={branchName}
            comparedBranch={comparedBranch}
            allBranches={accessibleBranches}
            currentBranchId={branchId}
            comparisonId={comparisonId}
            onSelectComparison={setComparisonId}
            totalRevenue={report.total}
          />

          <RevenueStructureDonut segments={revenueSegments} totalRevenue={report.total} />
        </div>

        <div className="grid gap-5 xl:grid-cols-2">
          <TopProductsTable products={topProducts} />
          <ResourceUtilizationList utilization={utilization} />
        </div>

        <BranchComparisonTable branches={report.branches} currentBranchId={branchId} days={days} />

        <div className="flex flex-wrap items-start gap-3 rounded-xl border border-dashed border-slate-200 bg-white/50 px-4 py-3 text-xs leading-relaxed text-slate-500">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />
          <div className="flex-1">
            <span className="font-medium text-slate-700">Kiến trúc kho dữ liệu Data Mart:</span> Báo cáo được truy
            vấn trực tiếp từ schema{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-600">analytics</code>, được nạp tự
            động qua mẻ Python Batch ETL và kiểm duyệt qua Cổng chất lượng dữ liệu (Data Quality Gate). Đảm bảo cách ly
            tuyệt đối với hiệu năng giao dịch OLTP trực tiếp.
          </div>
          <span className="inline gap-1.5 text-slate-400">
            {periodTrendIcon}
            Kỳ trước: {money(report.previousTotal)}
          </span>
        </div>
      </>
    );
  };

  return (
    <div className="stack reports-page">
      <PageHeader
        eyebrow="KHO DỮ LIỆU PHÂN TÍCH (DATA MART)"
        title="Báo cáo & phân tích"
        description={headerDescription}
        actions={
          canView && branchId ? (
            <div className="inline gap-2">
              <Button variant="secondary" onClick={() => loadReports(true)} disabled={loading || refreshing}>
                <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Tải lại
              </Button>
              <Button variant="primary" onClick={exportReport} disabled={loading}>
                <Download size={15} /> Xuất CSV
              </Button>
            </div>
          ) : undefined
        }
      />

      {profile.isPending && <output className="panel block p-6">Đang kiểm tra quyền truy cập…</output>}
      {profile.isError && (
        <div role="alert" className="panel flex items-center justify-between gap-3 p-6">
          <span>Không thể kiểm tra quyền: {profile.error.message}</span>
          <Button variant="secondary" onClick={() => void profile.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {profile.isSuccess && !canView && (
        <p className="panel p-6">Báo cáo &amp; phân tích doanh thu chỉ dành cho chủ doanh nghiệp và quản lý chi nhánh.</p>
      )}
      {canView && !branchId && (
        <p className="panel p-6">Tài khoản chưa được cấp quyền cho chi nhánh nào.</p>
      )}

      {exportNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          <span>{exportNotice}</span>
          <button type="button" className="font-medium underline" onClick={() => setExportNotice(null)}>
            Đóng
          </button>
        </div>
      )}

      {canView && branchId && (
        <>
          <div className="toolbar flex-wrap justify-between gap-3">
            <div className="inline flex-wrap gap-2">
              <div className="filters" aria-label="Khoảng thời gian báo cáo">
                {[7, 14, 30].map((value) => (
                  <button
                    key={value}
                    className={`filter-button ${days === value ? 'active' : ''}`}
                    onClick={() => {
                      setDays(value);
                      setHoveredDay(null);
                    }}
                    aria-pressed={days === value}
                  >
                    {value} ngày
                  </button>
                ))}
              </div>
              <span className="inline gap-2 text-xs text-slate-500">
                <CalendarDays size={15} /> {dateLabel(report.start)} – {dateLabel(dateRanges.today)}/
                {dateRanges.today.getFullYear()}
              </span>
            </div>

            <div className="inline flex-wrap gap-2 text-xs">
              <BatchStatusBadge batchInfo={batchInfo} />
            </div>
          </div>

          {error && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
              <div className="inline gap-2">
                <AlertCircle size={16} className="shrink-0 text-red-600" />
                <span>Không thể tải dữ liệu báo cáo: {error}</span>
              </div>
              <Button variant="secondary" size="sm" onClick={() => loadReports(true)}>
                Thử lại
              </Button>
            </div>
          )}

          {renderReportContent()}
        </>
      )}
    </div>
  );
}
