import type { CatalogItemDto } from './catalogApi';

function splitCode(code: string): [string, string] | null {
  let end = code.length;
  while (end > 1 && code.charCodeAt(end - 1) >= 48 && code.charCodeAt(end - 1) <= 57) end--;
  if (end === code.length || /[\r\n\u2028\u2029]/.test(code)) return null;
  return [code.slice(0, end), code.slice(end)];
}

export function suggestCatalogCode(category: string, items: CatalogItemDto[]): string {
  const group = category.trim().toLocaleLowerCase('vi');
  const patterns = new Map<string, { prefix: string; count: number }>();
  for (const item of items) {
    if (item.category.trim().toLocaleLowerCase('vi') !== group) continue;
    const match = splitCode(item.code);
    if (!match) continue;
    const key = match[0].toLocaleLowerCase('vi');
    const pattern = patterns.get(key) ?? { prefix: match[0], count: 0 };
    pattern.count++;
    patterns.set(key, pattern);
  }
  const ranked = [...patterns.entries()].sort((a, b) => b[1].count - a[1].count);
  if (!group || !ranked.length || (ranked[1] && ranked[0][1].count === ranked[1][1].count)) return '';
  const [prefixKey, pattern] = ranked[0];
  let largest = -1n;
  let width = 0;
  for (const item of items) {
    const match = splitCode(item.code);
    if (!match || match[0].toLocaleLowerCase('vi') !== prefixKey) continue;
    const number = BigInt(match[1]);
    if (number > largest) { largest = number; width = match[1].length; }
  }
  const candidate = pattern.prefix + (largest + 1n).toString().padStart(width, '0');
  return candidate.length <= 50 ? candidate : '';
}

export function parseThousands(value: string): number | null {
  const match = /^(\d{1,10})(?:[.,](\d{1,5}))?$/.exec(value.trim());
  if (!match) return null;
  const cents = BigInt(match[1]) * 100000n + BigInt((match[2] ?? '').padEnd(5, '0'));
  if (cents > 999999999999999n) return null;
  return Number(cents) / 100;
}

export function formatThousands(value: number): string {
  const [whole, fraction] = value.toFixed(2).split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction);
  let remainder = (cents % 100000n).toString().padStart(5, '0');
  while (remainder.endsWith('0')) remainder = remainder.slice(0, -1);
  return `${cents / 100000n}${remainder ? `.${remainder}` : ''}`;
}
