export type HistoryRangePreset = 'today' | '7d' | '30d' | 'all';

export const HISTORY_PAGE_SIZE = 20;

export const HISTORY_RANGE_OPTIONS: ReadonlyArray<{ id: HistoryRangePreset; label: string }> = [
  { id: 'today', label: 'Hôm nay' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' },
  { id: 'all', label: 'Tất cả' },
];

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

function formatVnDate(date: Date): string {
  return VN_DATE_FORMATTER.format(date);
}

export function resolveHistoryDates(preset: HistoryRangePreset, now: Date = new Date()): { from?: string; to?: string } {
  if (preset === 'all') return {};
  const today = formatVnDate(now);
  if (preset === 'today') return { from: today, to: today };
  const daysBack = preset === '7d' ? 6 : 29;
  const start = new Date(now.getTime() - daysBack * 86_400_000);
  return { from: formatVnDate(start), to: today };
}
