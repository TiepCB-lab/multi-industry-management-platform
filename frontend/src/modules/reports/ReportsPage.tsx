import { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, CircleDollarSign, Database, Download, Info, ReceiptText, Timer, TrendingUp } from 'lucide-react';
import { Badge, Button, EmptyState, PageHeader, StatCard } from '@/shared/components/ui';
import { money, orderTotal, useWorkspace } from '@/shared/store/workspace';

const dateLabel = (date: Date) => date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const compact = (value: number) => value >= 1_000_000 ? `${Number((value / 1_000_000).toFixed(1))}tr` : value >= 1_000 ? `${Number((value / 1_000).toFixed(0))}k` : String(Math.round(value));
const number = (value: number) => value.toLocaleString('vi-VN');
const channelDefinitions = [
  { id: 'CASH', name: 'Tiền mặt', color: '#168b77' },
  { id: 'TRANSFER', name: 'Chuyển khoản', color: '#6ba6e8' },
  { id: 'CARD', name: 'Thẻ', color: '#e8b05b' },
  { id: 'UNKNOWN', name: 'Chưa phân loại', color: '#9ba8b8' },
];

function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function percentageChange(current: number, previous: number) {
  if (!previous) return current ? 'Chưa có kỳ trước để so sánh' : 'Không thay đổi so với kỳ trước';
  const percentage = ((current - previous) / previous) * 100;
  return `${percentage >= 0 ? '+' : ''}${percentage.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}% so với kỳ trước`;
}

export function ReportsPage() {
  const { state, branchId, branch, resources, sessions, notify } = useWorkspace();
  const [days, setDays] = useState(7);
  const [comparisonId, setComparisonId] = useState('');
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => { const interval = window.setInterval(() => setClock(Date.now()), 60_000); return () => window.clearInterval(interval); }, []);
  const comparedBranch = state.branches.find((item) => item.id === comparisonId && item.id !== branchId);

  const report = useMemo(() => {
    const now = new Date(clock);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = new Date(today);
    start.setDate(start.getDate() - days + 1);
    const end = new Date(today);
    end.setDate(end.getDate() + 1);
    const previousStart = new Date(start);
    previousStart.setDate(previousStart.getDate() - days);
    const paidOrders = state.orders.filter((order) => order.status === 'COMPLETED' && order.paidAt && Number.isFinite(new Date(order.paidAt).getTime()));
    const inRange = paidOrders.filter((order) => new Date(order.paidAt!).getTime() >= start.getTime() && new Date(order.paidAt!).getTime() < end.getTime());
    const current = inRange.filter((order) => order.branchId === branchId);
    const previous = paidOrders.filter((order) => order.branchId === branchId && new Date(order.paidAt!).getTime() >= previousStart.getTime() && new Date(order.paidAt!).getTime() < start.getTime());
    const total = current.reduce((sum, order) => sum + orderTotal(order), 0);
    const previousTotal = previous.reduce((sum, order) => sum + orderTotal(order), 0);
    const daily = Array.from({ length: days }, (_, index) => {
      const date = new Date(start);
      date.setDate(date.getDate() + index);
      const key = dateKey(date);
      const orders = current.filter((order) => dateKey(new Date(order.paidAt!)) === key);
      const comparisonOrders = inRange.filter((order) => order.branchId === comparedBranch?.id && dateKey(new Date(order.paidAt!)) === key);
      return { date, revenue: orders.reduce((sum, order) => sum + orderTotal(order), 0), count: orders.length, comparison: comparisonOrders.reduce((sum, order) => sum + orderTotal(order), 0) };
    });
    const products = new Map<string, { id: string; name: string; quantity: number; revenue: number }>();
    current.forEach((order) => order.items.forEach((item) => {
      const existing = products.get(item.productId) ?? { id: item.productId, name: item.name, quantity: 0, revenue: 0 };
      existing.quantity += item.quantity;
      existing.revenue += item.quantity * item.price;
      products.set(item.productId, existing);
    }));
    const channels = channelDefinitions.map((channel) => ({ ...channel, count: current.filter((order) => (order.paymentMethod ?? 'UNKNOWN') === channel.id).length, total: current.filter((order) => (order.paymentMethod ?? 'UNKNOWN') === channel.id).reduce((sum, order) => sum + orderTotal(order), 0) }));
    const trackedResources = resources.filter((resource) => resource.type !== 'TABLE');
    const observedMinutes = Math.max(1, (now.getTime() - start.getTime()) / 60_000);
    const utilization = trackedResources.map((resource) => {
      const intervals = sessions.filter((session) => session.resourceId === resource.id && session.status !== 'CANCELLED').map((session) => ({
        start: Math.max(start.getTime(), new Date(session.startedAt).getTime()),
        end: Math.min(now.getTime(), session.endedAt ? new Date(session.endedAt).getTime() : now.getTime()),
      })).filter((interval) => Number.isFinite(interval.start) && Number.isFinite(interval.end) && interval.end > interval.start).sort((a, b) => a.start - b.start);
      let usedMs = 0;
      let previousEnd = start.getTime();
      for (const interval of intervals) {
        usedMs += Math.max(0, interval.end - Math.max(interval.start, previousEnd));
        previousEnd = Math.max(previousEnd, interval.end);
      }
      return { ...resource, minutes: usedMs / 60_000, percentage: Math.min(100, (usedMs / 60_000 / observedMinutes) * 100) };
    }).sort((a, b) => b.minutes - a.minutes);
    const occupancy = trackedResources.length ? utilization.reduce((sum, resource) => sum + resource.percentage, 0) / trackedResources.length : 0;
    const branches = state.branches.map((item) => {
      const orders = inRange.filter((order) => order.branchId === item.id);
      return { ...item, count: orders.length, revenue: orders.reduce((sum, order) => sum + orderTotal(order), 0) };
    }).sort((a, b) => b.revenue - a.revenue);
    const missingPaidAt = state.orders.filter((order) => order.branchId === branchId && order.status === 'COMPLETED' && (!order.paidAt || !Number.isFinite(new Date(order.paidAt).getTime()))).length;
    return { start, daily, current, total, previousTotal, previousCount: previous.length, topProducts: [...products.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5), channels, utilization, occupancy, branches, missingPaidAt };
  }, [state.orders, state.branches, branchId, days, comparedBranch?.id, resources, sessions, clock]);

  const chartMax = Math.max(100_000, ...report.daily.flatMap((day) => [day.revenue, comparedBranch ? day.comparison : 0]));
  const yMax = Math.ceil(chartMax / (chartMax > 5_000_000 ? 1_000_000 : 100_000)) * (chartMax > 5_000_000 ? 1_000_000 : 100_000);
  const chart = { left: 62, right: 802, top: 22, bottom: 236 };
  const x = (index: number) => chart.left + (index / (report.daily.length - 1)) * (chart.right - chart.left);
  const y = (value: number) => chart.bottom - (value / yMax) * (chart.bottom - chart.top);
  const points = report.daily.map((day, index) => `${x(index)},${y(day.revenue)}`).join(' ');
  const selectedIndex = Math.min(hoveredDay ?? report.daily.length - 1, report.daily.length - 1);
  const selectedDay = report.daily[selectedIndex];
  let channelOffset = 0;
  const donutSegments = report.channels.filter((channel) => channel.total > 0).map((channel) => {
    const offset = channelOffset;
    const share = channel.total / report.total;
    channelOffset += share;
    return { ...channel, offset, share };
  });

  function exportReport() {
    const rows: (string | number)[][] = [
      ['Chi nhánh', branch.name],
      ['Nguồn', 'Dữ liệu demo trong trình duyệt; đơn hoàn tất theo thời điểm thanh toán'],
      ['Ngày', 'Số đơn hoàn tất', 'Doanh thu (VND)', ...(comparedBranch ? [`Doanh thu ${comparedBranch.name} (VND)`] : [])],
      ...report.daily.map((day) => [day.date.toLocaleDateString('vi-VN'), day.count, day.revenue, ...(comparedBranch ? [day.comparison] : [])]),
      ['Tổng', report.current.length, report.total, ...(comparedBranch ? [report.daily.reduce((sum, day) => sum + day.comparison, 0)] : [])],
    ];
    const blob = new Blob(['\uFEFF', rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bao-cao-doanh-thu-${dateKey(report.start)}-${dateKey(new Date())}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    notify('Đã xuất báo cáo CSV. Có thể mở bằng Excel.');
  }

  return (
    <div className="stack reports-page">
      <PageHeader eyebrow="HIỂU RÕ HOẠT ĐỘNG" title="Báo cáo & phân tích" description={`Theo dõi doanh thu và hiệu quả vận hành tại ${branch.name}.`} actions={<Button variant="secondary" onClick={exportReport}><Download size={16} /> Xuất báo cáo</Button>} />

      <div className="toolbar flex-wrap gap-3">
        <div className="inline flex-wrap gap-2">
          <div className="filters" aria-label="Khoảng thời gian báo cáo">
            {[7, 14, 30].map((value) => <button key={value} className={`filter-button ${days === value ? 'active' : ''}`} onClick={() => { setDays(value); setHoveredDay(null); }} aria-pressed={days === value}>{value} ngày</button>)}
          </div>
          <span className="inline gap-2 text-xs text-slate-500"><CalendarDays size={15} /> {dateLabel(report.start)} – {dateLabel(new Date())}/{new Date().getFullYear()}</span>
        </div>
        <Badge tone="blue"><Database size={12} /> Dữ liệu demo trực tiếp</Badge>
      </div>

      <div className="metric-grid">
        <StatCard label="Doanh thu đã thanh toán" value={money(report.total)} detail={percentageChange(report.total, report.previousTotal)} icon={CircleDollarSign} tone="green" />
        <StatCard label="Đơn hàng hoàn tất" value={number(report.current.length)} detail={percentageChange(report.current.length, report.previousCount)} icon={ReceiptText} tone="blue" />
        <StatCard label="Giá trị đơn trung bình" value={money(report.current.length ? Math.round(report.total / report.current.length) : 0)} detail="Doanh thu / số đơn hoàn tất" icon={TrendingUp} tone="amber" />
        <StatCard label="Sử dụng tài nguyên tính giờ" value={report.utilization.length ? `${report.occupancy.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—'} detail="Bình quân theo toàn bộ thời gian 24h/ngày" icon={Timer} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="panel min-w-0 overflow-hidden">
          <div className="panel-header flex-wrap gap-3">
            <div><h2 className="panel-title">Xu hướng doanh thu</h2><p className="muted mt-1 text-xs">Ghi nhận theo ngày thanh toán thành công</p></div>
            <label className="inline gap-2 text-xs text-slate-500">So sánh
              <select className="select max-w-48" aria-label="Chi nhánh so sánh" value={comparedBranch?.id ?? ''} onChange={(event) => setComparisonId(event.target.value)}>
                <option value="">Không so sánh</option>
                {state.branches.filter((item) => item.id !== branchId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-4">
            <div><p className="text-xs text-slate-500">Ngày {selectedDay.date.toLocaleDateString('vi-VN')}</p><p className="mt-1 text-2xl font-semibold tracking-tight text-slate-800">{money(selectedDay.revenue)} <span className="ml-2 text-xs font-normal tracking-normal text-slate-400">{selectedDay.count} đơn</span></p></div>
            <div className="flex flex-col gap-1.5 text-xs text-slate-500">
              <span className="inline gap-2"><span className="h-2 w-2 rounded-full bg-emerald-600" />{branch.name}</span>
              {comparedBranch && <span className="inline gap-2"><span className="h-2 w-2 rounded-full bg-blue-400" />{comparedBranch.name} · {money(selectedDay.comparison)}</span>}
            </div>
          </div>
          <div className="px-2 pb-1 pt-4 sm:px-4">
            <svg viewBox="0 0 830 275" className="report-chart w-full overflow-visible" role="img" aria-label={`Biểu đồ doanh thu ${days} ngày của ${branch.name}. Tổng ${money(report.total)}.`}>
              <defs><linearGradient id="report-revenue-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#168b77" stopOpacity=".2" /><stop offset="100%" stopColor="#168b77" stopOpacity=".015" /></linearGradient></defs>
              {[0, 1, 2, 3, 4].map((tick) => <g key={tick}><line x1={chart.left} x2={chart.right} y1={y(yMax * tick / 4)} y2={y(yMax * tick / 4)} stroke="#e7ecf0" strokeDasharray="4 5" /><text x={chart.left - 12} y={y(yMax * tick / 4) + 4} textAnchor="end" fontSize="11" fill="#64776b">{compact(yMax * tick / 4)}</text></g>)}
              <polygon points={`${chart.left},${chart.bottom} ${points} ${chart.right},${chart.bottom}`} fill="url(#report-revenue-fill)" />
              {comparedBranch && <polyline points={report.daily.map((day, index) => `${x(index)},${y(day.comparison)}`).join(' ')} fill="none" stroke="#6ba6e8" strokeWidth="2" strokeDasharray="5 5" strokeLinejoin="round" />}
              <polyline points={points} fill="none" stroke="#168b77" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
              <line x1={x(selectedIndex)} x2={x(selectedIndex)} y1={chart.top} y2={chart.bottom} stroke="#168b77" strokeOpacity=".25" strokeDasharray="4 4" />
              <circle cx={x(selectedIndex)} cy={y(selectedDay.revenue)} r="5" fill="#168b77" stroke="white" strokeWidth="3" />
              {report.daily.map((day, index) => <g key={dateKey(day.date)}>
                {(days <= 7 || index % Math.ceil(days / 7) === 0 || index === days - 1) && <text x={x(index)} y={262} textAnchor="middle" fontSize="11" fill="#94a3b8">{dateLabel(day.date)}</text>}
                <rect x={Math.max(chart.left, x(index) - (chart.right - chart.left) / (days - 1) / 2)} y={chart.top} width={Math.min(chart.right, x(index) + (chart.right - chart.left) / (days - 1) / 2) - Math.max(chart.left, x(index) - (chart.right - chart.left) / (days - 1) / 2)} height={chart.bottom - chart.top} fill="transparent" onMouseEnter={() => setHoveredDay(index)} onFocus={() => setHoveredDay(index)} onClick={() => setHoveredDay(index)} tabIndex={0} role="button" aria-label={`${dateLabel(day.date)}: ${money(day.revenue)}, ${day.count} đơn`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setHoveredDay(index); } }} className="cursor-crosshair focus:outline-emerald-400" />
              </g>)}
            </svg>
          </div>
          <div className="flex items-center gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500"><Info size={14} className="shrink-0" />Tổng thu gồm tiền món, phí giờ và thuế của đơn. Đơn mở và đơn hủy được loại khỏi báo cáo.</div>
        </section>

        <section className="panel">
          <div className="panel-header"><div><h2 className="panel-title">Phương thức thanh toán</h2><p className="muted mt-1 text-xs">Tỷ trọng theo doanh thu</p></div></div>
          <div className="flex justify-center py-6">
            <div className="relative flex h-40 w-40 items-center justify-center" role="img" aria-label={report.channels.map((channel) => `${channel.name}: ${money(channel.total)}`).join(', ')}><svg viewBox="0 0 160 160" className="absolute inset-0 h-full w-full" aria-hidden="true"><circle cx="80" cy="80" r="69" fill="none" stroke="#edf1ee" strokeWidth="14" />{donutSegments.map((channel) => <circle key={channel.id} cx="80" cy="80" r="69" fill="none" stroke={channel.color} strokeWidth="14" strokeDasharray={`${channel.share * 433.54} ${433.54}`} strokeDashoffset={-channel.offset * 433.54} transform="rotate(-90 80 80)" />)}</svg>
              <div className="relative z-10 flex h-[122px] w-[122px] flex-col items-center justify-center rounded-full bg-white"><span className="text-3xl font-semibold tracking-tight text-slate-800">{number(report.current.length)}</span><span className="mt-1 text-xs text-slate-400">đơn thanh toán</span></div>
            </div>
          </div>
          <div className="space-y-4 px-5 pb-6">
            {report.channels.filter((channel) => channel.id !== 'UNKNOWN' || channel.total > 0).map((channel) => <div key={channel.id} className="flex items-center justify-between gap-3 text-xs"><div><span className="inline gap-2 text-slate-600"><span className="h-2 w-2 rounded-full" style={{ background: channel.color }} />{channel.name}</span><p className="mt-1 pl-4 text-[11px] text-slate-400">{number(channel.count)} giao dịch</p></div><span className="text-right font-medium text-slate-700">{money(channel.total)}<span className="ml-2 inline-block min-w-9 text-slate-400">{report.total ? Math.round(channel.total / report.total * 100) : 0}%</span></span></div>)}
          </div>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel overflow-hidden">
          <div className="panel-header"><div><h2 className="panel-title">Sản phẩm bán chạy</h2><p className="muted mt-1 text-xs">Top 5 theo tiền món · chưa gồm thuế và phí giờ</p></div><span className="rounded-lg bg-amber-50 p-2 text-amber-600"><BarChart3 size={18} /></span></div>
          {report.topProducts.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Sản phẩm</th><th className="text-right">Đã bán</th><th className="text-right">Doanh thu</th></tr></thead><tbody>{report.topProducts.map((product, index) => <tr key={product.id}><td><div className="inline gap-3"><span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${index === 0 ? 'bg-amber-50 text-amber-600' : 'bg-slate-50 text-slate-400'}`}>{String(index + 1).padStart(2, '0')}</span><span className="cell-main">{product.name}</span></div></td><td className="text-right text-slate-500">{number(product.quantity)}</td><td className="text-right font-semibold text-slate-700">{money(product.revenue)}</td></tr>)}</tbody></table></div> : <EmptyState title="Chưa có sản phẩm bán ra" description="Các món trong đơn đã thanh toán sẽ được tổng hợp ở đây." />}
        </section>

        <section className="panel">
          <div className="panel-header"><div><h2 className="panel-title">Hiệu suất bàn & phòng tính giờ</h2><p className="muted mt-1 text-xs">Thời gian có phiên / tổng thời gian quan sát</p></div><span className="rounded-lg bg-teal-50 p-2 text-teal-600"><Timer size={18} /></span></div>
          {report.utilization.length ? <div className="space-y-4 px-5 py-5">{report.utilization.slice(0, 6).map((resource) => <div key={resource.id}><div className="mb-2 flex items-center justify-between gap-2 text-xs"><span className="font-medium text-slate-700">{resource.name}<span className="ml-2 font-normal text-slate-400">{(resource.minutes / 60).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giờ</span></span><span className="font-semibold text-slate-600">{resource.percentage.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-500" style={{ width: `${resource.percentage}%` }} /></div></div>)}<p className="flex gap-2 pt-1 text-[11px] leading-relaxed text-slate-400"><Info size={13} className="mt-0.5 shrink-0" />Theo danh sách tài nguyên hiện tại, từ 00:00 đầu kỳ đến nay; gồm phiên đang chạy, chưa loại giờ đóng cửa. Phiên hủy và bàn F&B không được tính.</p></div> : <EmptyState title="Chi nhánh chưa có tài nguyên tính giờ" description="Báo cáo này dành cho bàn bi-a và phòng karaoke." />}
        </section>
      </div>

      <section className="panel overflow-hidden">
        <div className="panel-header"><div><h2 className="panel-title">So sánh chi nhánh</h2><p className="muted mt-1 text-xs">Cùng kỳ báo cáo · {days} ngày gần nhất</p></div><Badge tone="neutral">{state.branches.length} chi nhánh demo</Badge></div>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Chi nhánh</th><th>Doanh thu trong hệ thống</th><th className="text-right">Đơn hoàn tất</th><th className="text-right">Giá trị đơn TB</th><th className="text-right">Doanh thu</th></tr></thead><tbody>{report.branches.map((item) => <tr key={item.id} className={item.id === branchId ? 'bg-emerald-50/30' : ''}><td><span className="cell-main">{item.name}</span>{item.id === branchId && <span className="cell-sub">Đang xem</span>}</td><td><div className="h-1.5 w-full min-w-20 max-w-48 rounded-full bg-slate-100"><div className={`h-full rounded-full ${item.id === branchId ? 'bg-teal-500' : 'bg-blue-300'}`} style={{ width: `${report.branches[0]?.revenue ? item.revenue / report.branches[0].revenue * 100 : 0}%` }} /></div></td><td className="text-right">{number(item.count)}</td><td className="text-right text-slate-500">{money(item.count ? Math.round(item.revenue / item.count) : 0)}</td><td className="text-right font-semibold text-slate-700">{money(item.revenue)}</td></tr>)}</tbody></table></div>
      </section>

      <div className="flex flex-wrap items-start gap-3 rounded-xl border border-dashed border-slate-200 bg-white/50 px-4 py-3 text-xs leading-relaxed text-slate-500">
        <Database size={16} className="mt-0.5 shrink-0 text-slate-400" />
        <div className="flex-1"><span className="font-medium text-slate-600">Phạm vi dữ liệu:</span> báo cáo được tính từ dữ liệu demo trong trình duyệt, cập nhật khi giao dịch thay đổi. Kết nối analytics API và pipeline ETL là bước triển khai tiếp theo.{report.missingPaidAt > 0 && <span className="ml-1 text-amber-700">Có {report.missingPaidAt} đơn hoàn tất thiếu thời điểm thanh toán hợp lệ và đã được loại khỏi báo cáo.</span>}</div>
        <span className="inline gap-1.5 text-slate-400">{report.total >= report.previousTotal ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}Kỳ trước: {money(report.previousTotal)}</span>
      </div>
    </div>
  );
}
