import {
  Beef,
  Beer,
  CakeSlice,
  Citrus,
  Coffee,
  CupSoda,
  Drumstick,
  Fish,
  Gift,
  Pizza,
  Popcorn,
  Salad,
  Soup,
  Sparkles,
  Tag,
  Utensils,
  Wine,
  type LucideIcon,
} from 'lucide-react';
import type { CatalogItemDto } from './catalogApi';

export type CategoryTone = 'sky' | 'coffee' | 'amber' | 'orange' | 'red' | 'teal' | 'emerald' | 'lime' | 'rose' | 'violet';

export interface CategoryVisual {
  icon: LucideIcon;
  tone: CategoryTone;
}

const FALLBACK_TONES: readonly CategoryTone[] = ['sky', 'orange', 'emerald', 'violet', 'amber', 'rose'];

const CATEGORY_RULES: ReadonlyArray<{ pattern: RegExp; icon: LucideIcon; tone: CategoryTone }> = [
  { pattern: /\b(ca phe|caphe|coffee|espresso|latte|cappuccino|bac xiu)\b/, icon: Coffee, tone: 'coffee' },
  { pattern: /\b(bia|beer|heineken|tiger|saigon|craft)\b/, icon: Beer, tone: 'amber' },
  { pattern: /\b(ruou|wine|cocktail|mocktail|vang|whisky|soju|bar)\b/, icon: Wine, tone: 'rose' },
  { pattern: /\b(nuoc|do uong|thuc uong|giai khat|tra|sua|sinh to|ep|soda|drink|beverage)\b/, icon: CupSoda, tone: 'sky' },
  { pattern: /\b(lau|pho|bun|mi|mien|sup|chao|canh|soup|noodle|hotpot)\b/, icon: Soup, tone: 'orange' },
  { pattern: /\b(nuong|thit|bo|heo|bbq|steak|beef|suon)\b/, icon: Beef, tone: 'red' },
  { pattern: /\b(hai san|ca|tom|muc|cua|oc|seafood|fish)\b/, icon: Fish, tone: 'teal' },
  { pattern: /\b(ga|chien|ran|xien|drumstick)\b/, icon: Drumstick, tone: 'amber' },
  { pattern: /\b(pizza|burger|fastfood|do an nhanh)\b/, icon: Pizza, tone: 'orange' },
  { pattern: /\b(khai vi|goi|salad|rau|nom)\b/, icon: Salad, tone: 'emerald' },
  { pattern: /\b(trai cay|hoa qua|fruit)\b/, icon: Citrus, tone: 'emerald' },
  { pattern: /\b(an vat|snack|do nham|kho|hat|bap|khoai)\b/, icon: Popcorn, tone: 'lime' },
  { pattern: /\b(trang mieng|banh|kem|che|ngot|cake|dessert|ice cream)\b/, icon: CakeSlice, tone: 'rose' },
  { pattern: /\b(do an|mon an|mon chinh|mon dac biet|com|xao|thuc an|food|meal)\b/, icon: Utensils, tone: 'orange' },
  { pattern: /\b(combo|set|goi|khuyen mai|qua)\b/, icon: Gift, tone: 'teal' },
  { pattern: /\b(karaoke|hat|mic|phong|bi a|bida|dich vu|phu thu|service|vip)\b/, icon: Sparkles, tone: 'violet' },
];

function normalizeCategory(value: string): string {
  return value
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .replaceAll(/đ/gi, 'd')
    .replaceAll(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();
}

function hashTone(normalized: string): CategoryTone {
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + (normalized.codePointAt(i) ?? 0)) % 2147483647;
  }
  return FALLBACK_TONES[Math.abs(hash) % FALLBACK_TONES.length];
}

export function resolveCategoryVisual(category: string, itemType?: CatalogItemDto['itemType']): CategoryVisual {
  const normalized = normalizeCategory(category);
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(normalized)) {
      return { icon: rule.icon, tone: rule.tone };
    }
  }
  if (itemType === 'SERVICE') {
    return { icon: Sparkles, tone: 'violet' };
  }
  return { icon: Tag, tone: hashTone(normalized || 'default') };
}

export function CategoryPill({ category, itemType }: Readonly<{ category: string; itemType?: CatalogItemDto['itemType'] }>) {
  const { icon: Icon, tone } = resolveCategoryVisual(category, itemType);
  return (
    <span className={`category-pill category-tone-${tone}`}>
      <Icon size={13} aria-hidden="true" />
      <span>{category}</span>
    </span>
  );
}

export function CategoryIconBadge({ category, itemType }: Readonly<{ category: string; itemType?: CatalogItemDto['itemType'] }>) {
  const { icon: Icon, tone } = resolveCategoryVisual(category, itemType);
  return (
    <span className={`category-icon-tile category-tone-${tone}`} aria-hidden="true">
      <Icon size={16} />
    </span>
  );
}

export function filterCatalogItems(items: CatalogItemDto[], categoryFilter: string, search: string) {
  const categories = [...new Set(items.map((item) => item.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
  const activeCategory = categoryFilter === 'ALL' || categories.includes(categoryFilter) ? categoryFilter : 'ALL';
  const counts: Record<string, number> = {};
  const itemTypes: Record<string, CatalogItemDto['itemType']> = {};
  for (const item of items) {
    const trimmed = item.category.trim();
    if (!trimmed) continue;
    counts[trimmed] = (counts[trimmed] ?? 0) + 1;
    itemTypes[trimmed] ??= item.itemType;
  }
  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const visible = items.filter((item) => {
    const matchesCategory = activeCategory === 'ALL' || item.category.trim() === activeCategory;
    const matchesSearch = !normalizedSearch || `${item.code} ${item.name} ${item.category}`.toLocaleLowerCase('vi').includes(normalizedSearch);
    return matchesCategory && matchesSearch;
  });
  return { categories, activeCategory, counts, itemTypes, visible };
}

export function CategoryFilterBar({
  categories,
  selected,
  counts,
  total,
  itemTypes,
  onSelect,
}: Readonly<{
  categories: string[];
  selected: string;
  counts: Record<string, number>;
  total: number;
  itemTypes?: Record<string, CatalogItemDto['itemType']>;
  onSelect: (category: string) => void;
}>) {
  if (categories.length === 0) return null;
  return (
    <fieldset className="category-filter-bar" aria-label="Lọc theo nhóm sản phẩm">
      <button type="button" className={`filter-chip ${selected === 'ALL' ? 'active' : ''}`} onClick={() => onSelect('ALL')}>
        Tất cả <span className="filter-chip-count">({total})</span>
      </button>
      {categories.map((category) => {
        const { icon: Icon, tone } = resolveCategoryVisual(category, itemTypes?.[category]);
        const isActive = selected === category;
        const stateClass = isActive ? 'active' : `category-tone-${tone}`;
        return (
          <button
            key={category}
            type="button"
            className={`filter-chip category-chip ${stateClass}`}
            onClick={() => onSelect(category)}
          >
            <Icon size={13} aria-hidden="true" />
            <span>{category}</span>
            <span className="filter-chip-count">({counts[category] ?? 0})</span>
          </button>
        );
      })}
    </fieldset>
  );
}
