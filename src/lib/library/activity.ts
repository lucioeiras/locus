import { ITEM_TYPES, type LibraryItem, type LibraryItemType } from './types';

export const CARD_TYPE_LABELS: Record<LibraryItemType, string> = {
  note: 'Notes',
  quote: 'Quotes',
  image: 'Images',
  video: 'Videos',
  pdf: 'PDFs',
  audio: 'Records',
  link: 'Links',
  article: 'Articles',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  tweet: 'Tweets',
  reddit: 'Reddit',
  book: 'Books',
  music: 'Music',
  movie: 'Movies',
  tvshow: 'TV Shows',
  game: 'Games',
};

export function validDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const day = value.match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/)?.[1];
  if (day && !parseDayKey(day)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseDayKey(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  return localDayKey(date) === value ? date : null;
}

export function matchesAddedDay(item: LibraryItem, day: string): boolean {
  const date = validDate(item.createdAt);
  return !!date && localDayKey(date) === day;
}

export function getLibraryActivity(items: LibraryItem[]) {
  const byDay: Record<string, number> = {};
  const byType = Object.fromEntries(ITEM_TYPES.map((type) => [type, 0])) as Record<
    LibraryItemType,
    number
  >;
  let firstSaved: Date | null = null;
  for (const item of items) {
    byType[item.type]++;
    const created = validDate(item.createdAt);
    if (created) {
      const key = localDayKey(created);
      byDay[key] = (byDay[key] ?? 0) + 1;
      if (!firstSaved || created < firstSaved) firstSaved = created;
    }
  }
  return {
    total: items.length,
    firstSaved,
    byDay,
    byType,
    activeDays: Object.keys(byDay).length,
  };
}

/** Stable intensity thresholds shared across all years. */
export function additionLevel(count: number): number {
  return count <= 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4;
}

export function getAdditionYears(byDay: Record<string, number>, currentYear: number): number[] {
  const years = new Set([currentYear]);
  for (const key of Object.keys(byDay)) {
    const date = parseDayKey(key);
    if (date && byDay[key] > 0) years.add(date.getFullYear());
  }
  return [...years].sort((a, b) => b - a);
}

export function getYearWeeks(year: number, mondayFirst: boolean): (string | null)[][] {
  const first = new Date(year, 0, 1);
  const offset = (first.getDay() + (mondayFirst ? 6 : 0)) % 7;
  const days = new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;
  return Array.from({ length: Math.ceil((offset + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const index = week * 7 + weekday - offset;
      return index < 0 || index >= days ? null : localDayKey(new Date(year, 0, index + 1));
    })
  );
}
