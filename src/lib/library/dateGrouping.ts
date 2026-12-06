import { translate } from '@/lib/i18n';
import { getLocaleForLanguage } from '@/lib/i18n/locale';
import { localDayKey, validDate } from '@/lib/library/activity';
import type { LibraryItem } from '@/lib/library/types';

export type DateGrouping = 'none' | 'day' | 'week' | 'month' | 'year';

export const DATE_GROUPINGS: readonly DateGrouping[] = ['none', 'day', 'week', 'month', 'year'];
export const DEFAULT_DATE_GROUPING: DateGrouping = 'year';

export type BoardDateHeader = {
  kind: 'date-header';
  id: string;
  grouping: Exclude<DateGrouping, 'none'>;
  /** First day of the period (local midnight); null for cards without a valid date. */
  start: Date | null;
  /** Last day of the period (local midnight); null for cards without a valid date. */
  end: Date | null;
};

export type BoardRow = LibraryItem | BoardDateHeader;

export function isDateHeader(row: BoardRow): row is BoardDateHeader {
  return (row as BoardDateHeader).kind === 'date-header';
}

function day(year: number, month: number, date: number): Date {
  const value = new Date(0);
  value.setFullYear(year, month, date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function period(
  date: Date,
  grouping: Exclude<DateGrouping, 'none'>,
  mondayFirst: boolean
): { key: string; start: Date; end: Date } {
  const year = date.getFullYear();
  const month = date.getMonth();
  if (grouping === 'year') {
    return { key: String(year), start: day(year, 0, 1), end: day(year, 11, 31) };
  }
  if (grouping === 'month') {
    return {
      key: `${year}-${String(month + 1).padStart(2, '0')}`,
      start: day(year, month, 1),
      end: day(year, month + 1, 0),
    };
  }
  if (grouping === 'week') {
    const offset = (date.getDay() + (mondayFirst ? 6 : 0)) % 7;
    const start = day(year, month, date.getDate() - offset);
    const end = day(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return { key: localDayKey(start), start, end };
  }
  const start = day(year, month, date.getDate());
  return { key: localDayKey(start), start, end: start };
}

export function buildBoardRows(
  items: LibraryItem[],
  grouping: DateGrouping,
  { mondayFirst }: { mondayFirst: boolean }
): BoardRow[] {
  if (grouping === 'none') return items;
  const rows: BoardRow[] = [];
  const seen = new Map<string, number>();
  let currentKey: string | null = null;
  for (const item of items) {
    const date = validDate(item.createdAt);
    const range = date ? period(date, grouping, mondayFirst) : null;
    const key = range?.key ?? 'undated';
    if (key !== currentKey) {
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      rows.push({
        kind: 'date-header',
        id: count === 1 ? `date-header:${key}` : `date-header:${key}:${count}`,
        grouping,
        start: range?.start ?? null,
        end: range?.end ?? null,
      });
      currentKey = key;
    }
    rows.push(item);
  }
  return rows;
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

function weekEnd(date: Date, language: 'pt' | 'en', locale: string, currentYear: number) {
  const month = date.toLocaleDateString(locale, { month: 'short' }).replace('.', '');
  const label =
    language === 'pt'
      ? `${date.getDate()} ${month.toLocaleLowerCase()}`
      : `${month} ${date.getDate()}`;
  if (date.getFullYear() === currentYear) return label;
  return language === 'pt' ? `${label} ${date.getFullYear()}` : `${label}, ${date.getFullYear()}`;
}

export function formatDateHeader(
  header: BoardDateHeader,
  { language, now }: { language: 'pt' | 'en'; now: Date }
): string {
  const { start, end } = header;
  if (!start || !end) return translate('No date');
  const locale = getLocaleForLanguage(language);
  const currentYear = now.getFullYear();
  switch (header.grouping) {
    case 'year':
      return String(start.getFullYear());
    case 'month':
      return capitalize(start.toLocaleDateString(locale, { month: 'long', year: 'numeric' }));
    case 'week':
      return `${weekEnd(start, language, locale, currentYear)} – ${weekEnd(end, language, locale, currentYear)}`;
    case 'day': {
      const today = localDayKey(now);
      const yesterday = localDayKey(day(currentYear, now.getMonth(), now.getDate() - 1));
      const key = localDayKey(start);
      if (key === today) return translate('Today');
      if (key === yesterday) return translate('Yesterday');
      return capitalize(
        start.toLocaleDateString(locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          ...(start.getFullYear() === currentYear ? {} : { year: 'numeric' }),
        })
      );
    }
  }
}
