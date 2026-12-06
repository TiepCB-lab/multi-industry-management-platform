import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { reportsApi, type DailyRevenueDto } from './reportsApi';

export const formatMoney = (value: number) => `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value)} đ`;
export const formatNumber = (value: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value);
export const formatDate = (date: string) => date.split('-').reverse().join('/');
export const vietnamToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function dateRange(preset: 'today' | '7' | '30' | 'month') {
  const end = vietnamToday();
  return { start: preset === 'today' ? end : preset === 'month' ? `${end.slice(0, 8)}01` : shiftDate(end, preset === '7' ? -6 : -29), end };
}
export function sumRevenue(rows: DailyRevenueDto[]) {
  return rows.reduce((total, row) => ({ revenue: total.revenue + Number(row.totalRevenue), completed: total.completed + Number(row.completedOrdersCount), cancelled: total.cancelled + Number(row.cancelledOrdersCount), product: total.product + Number(row.productRevenue), time: total.time + Number(row.timeServiceRevenue) }), { revenue: 0, completed: 0, cancelled: 0, product: 0, time: 0 });
}
export function RevenueBreakdownNotice({ total, product, time }: Readonly<{ total: number; product: number; time: number }>) {
  if (Math.abs(total - product - time) < 0.005) return null;
  return <p role="status" className="text-sm">Tổng tiền món và tiền giờ ({formatMoney(product + time)}) khác tổng doanh thu ({formatMoney(total)}) trong dữ liệu báo cáo; cần đối soát.</p>;
}

export function Freshness({ enabled, tenantId }: Readonly<{ enabled: boolean; tenantId?: string }>) {
  const batch = useQuery({ queryKey: ['analytics-batch', tenantId], queryFn: reportsApi.getLatestBatchInfo, enabled, retry: false });
  if (!enabled) return null;
  if (batch.isPending) return <p className="muted text-sm">Đang kiểm tra lần cập nhật báo cáo…</p>;
  if (batch.isError) return <p className="text-sm" role="status">Không xác định được độ mới báo cáo. <button className="underline" onClick={() => void batch.refetch()}>Thử lại</button></p>;
  if (!batch.data) return <p className="muted text-sm">Chưa có thông tin lần cập nhật báo cáo.</p>;
  const cutoff = batch.data.status === 'SUCCESS' && batch.data.lastExtractedTimestamp;
  return <p className="muted text-sm">{cutoff ? `Lần xử lý toàn hệ thống gần nhất lấy dữ liệu đến ${new Date(cutoff).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.` : 'Lần xử lý toàn hệ thống gần nhất chưa thành công hoặc chưa có mốc dữ liệu.'} Dữ liệu theo chi nhánh có thể chưa đầy đủ.</p>;
}

type Point = { name: string; value: number };
const colors = ['#167b5b', '#8db99b', '#d1ab61', '#a5aaa6'];
export function RevenueChart({ rows }: Readonly<{ rows: DailyRevenueDto[] }>) {
  const points: { date: string; totalRevenue: number | null }[] = [];
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    if (previous && shiftDate(previous.date, 1) < row.date) points.push({ date: shiftDate(previous.date, 1), totalRevenue: null });
    points.push({ date: row.date, totalRevenue: Number(row.totalRevenue) });
  });
  return <><p className="muted text-sm">Chỉ hiển thị ngày có dữ liệu; khoảng trống không được tính là doanh thu 0.</p><div style={{ width: '100%', height: 260 }} aria-label="Biểu đồ doanh thu theo ngày"><ResponsiveContainer width="100%" height="100%"><AreaChart data={points} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}><CartesianGrid stroke="#e5ede8" vertical={false} /><XAxis dataKey="date" tickFormatter={formatDate} minTickGap={24} fontSize={11} /><YAxis tickFormatter={value => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(value)} fontSize={11} width={58} /><Tooltip labelFormatter={label => formatDate(String(label))} formatter={value => formatMoney(Number(value))} /><Area name="Doanh thu" type="linear" dataKey="totalRevenue" stroke="#167b5b" fill="#dcefe4" strokeWidth={2} connectNulls={false} /></AreaChart></ResponsiveContainer></div></>;
}
export function BarChartPanel({ rows, valueLabel, currency = false }: Readonly<{ rows: Point[]; valueLabel: string; currency?: boolean }>) {
  return <div style={{ width: '100%', height: Math.max(230, rows.length * 45) }} aria-label={`Biểu đồ ${valueLabel}`}><ResponsiveContainer width="100%" height="100%"><BarChart data={rows} layout="vertical" margin={{ right: 24, left: 10 }}><CartesianGrid stroke="#e5ede8" horizontal={false} /><XAxis type="number" fontSize={11} tickFormatter={value => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(value)} /><YAxis type="category" dataKey="name" width={125} fontSize={11} /><Tooltip formatter={value => currency ? formatMoney(Number(value)) : formatNumber(Number(value))} /><Bar name={valueLabel} dataKey="value" fill="#167b5b" /></BarChart></ResponsiveContainer></div>;
}
export function DonutChart({ rows, currency = false }: Readonly<{ rows: Point[]; currency?: boolean }>) {
  return <div style={{ width: '100%', height: 240 }} aria-label="Biểu đồ cơ cấu"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={rows} dataKey="value" nameKey="name" innerRadius={56} outerRadius={82}>{rows.map((row, index) => <Cell key={row.name} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={value => currency ? formatMoney(Number(value)) : formatNumber(Number(value))} /><Legend /></PieChart></ResponsiveContainer></div>;
}
export function BranchChart({ rows }: Readonly<{ rows: Point[] }>) {
  return <div style={{ width: '100%', height: 260 }} aria-label="Biểu đồ doanh thu chi nhánh"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}><CartesianGrid stroke="#e5ede8" vertical={false} /><XAxis dataKey="name" fontSize={11} /><YAxis width={58} fontSize={11} tickFormatter={value => new Intl.NumberFormat('vi-VN', { notation: 'compact' }).format(value)} /><Tooltip formatter={value => formatMoney(Number(value))} /><Bar dataKey="value" name="Doanh thu" fill="#167b5b" /></BarChart></ResponsiveContainer></div>;
}
