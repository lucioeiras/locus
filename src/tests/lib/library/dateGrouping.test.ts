import { setActiveLanguage } from '@/lib/i18n/locale';
import {
  buildBoardRows,
  formatDateHeader,
  isDateHeader,
  type BoardDateHeader,
  type BoardRow,
  type DateGrouping,
} from '@/lib/library/dateGrouping';
import type { LibraryItem } from '@/lib/library/types';

const local = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour, 0, 0, 0);

const note = (id: string, createdAt: string): LibraryItem => ({
  id,
  version: 1,
  type: 'note',
  text: 'test',
  createdAt,
  updatedAt: createdAt,
});

const at = (id: string, year: number, month: number, day: number, hour = 12) =>
  note(id, local(year, month, day, hour).toISOString());

const headers = (rows: BoardRow[]) => rows.filter(isDateHeader);
const shape = (rows: BoardRow[]) => rows.map((row) => (isDateHeader(row) ? row.id : row.id));
const options = { mondayFirst: true };

beforeEach(() => setActiveLanguage('en'));

describe('buildBoardRows', () => {
  it('returns the items untouched when grouping is off', () => {
    const items = [at('a', 2026, 12, 5), at('b', 2025, 1, 1)];
    expect(buildBoardRows(items, 'none', options)).toEqual(items);
  });

  it('returns no rows for an empty list', () => {
    expect(buildBoardRows([], 'year', options)).toEqual([]);
  });

  it('groups by year', () => {
    const items = [at('a', 2026, 12, 5), at('b', 2026, 3, 1), at('c', 2025, 7, 10)];
    expect(shape(buildBoardRows(items, 'year', options))).toEqual([
      'date-header:2026',
      'a',
      'b',
      'date-header:2025',
      'c',
    ]);
  });

  it('groups by month', () => {
    const items = [at('a', 2026, 12, 5), at('b', 2026, 12, 1), at('c', 2026, 11, 30)];
    const rows = buildBoardRows(items, 'month', options);
    expect(headers(rows)).toHaveLength(2);
    expect(shape(rows)).toEqual(['date-header:2026-12', 'a', 'b', 'date-header:2026-11', 'c']);
  });

  it('groups by week starting on monday', () => {
    const items = [at('a', 2026, 12, 6), at('b', 2026, 11, 30)];
    const rows = buildBoardRows(items, 'week', { mondayFirst: true });
    const [header] = headers(rows);
    expect(headers(rows)).toHaveLength(1);
    expect(header.start).toEqual(local(2026, 11, 30, 0));
    expect(header.end).toEqual(local(2026, 12, 6, 0));
  });

  it('groups by week starting on sunday', () => {
    const items = [at('a', 2026, 12, 6), at('b', 2026, 11, 30)];
    const rows = buildBoardRows(items, 'week', { mondayFirst: false });
    expect(headers(rows)).toHaveLength(2);
    expect(headers(rows)[0].start).toEqual(local(2026, 12, 6, 0));
  });

  it('groups by day regardless of the time', () => {
    const items = [at('a', 2026, 12, 6, 23), at('b', 2026, 12, 6, 1)];
    expect(headers(buildBoardRows(items, 'day', options))).toHaveLength(1);
  });

  it.each<DateGrouping>(['none', 'day', 'week', 'month', 'year'])(
    'keeps the card order when grouping by %s',
    (grouping) => {
      const items = [
        at('a', 2026, 12, 6),
        at('b', 2026, 12, 1),
        at('c', 2025, 6, 1),
        note('d', 'not-a-date'),
        at('e', 2024, 1, 1),
      ];
      expect(buildBoardRows(items, grouping, options).filter((row) => !isDateHeader(row))).toEqual(
        items
      );
    }
  );

  it('puts cards without a valid date under an undated header', () => {
    const rows = buildBoardRows([note('a', ''), note('b', 'not-a-date')], 'year', options);
    expect(shape(rows)).toEqual(['date-header:undated', 'a', 'b']);
    expect(headers(rows)[0].start).toBeNull();
  });

  it('keeps header ids unique when a period comes back later in the list', () => {
    const items = [at('a', 2026, 1, 1), at('b', 2025, 1, 1), at('c', 2026, 2, 1)];
    expect(headers(buildBoardRows(items, 'year', options)).map((header) => header.id)).toEqual([
      'date-header:2026',
      'date-header:2025',
      'date-header:2026:2',
    ]);
  });
});

describe('formatDateHeader', () => {
  const now = local(2026, 12, 6, 12);
  const header = (
    grouping: BoardDateHeader['grouping'],
    start: Date | null,
    end: Date | null = start
  ): BoardDateHeader => ({ kind: 'date-header', id: 'x', grouping, start, end });
  const format = (value: BoardDateHeader, language: 'en' | 'pt') => {
    setActiveLanguage(language);
    return formatDateHeader(value, { language, now });
  };

  it('formats years', () => {
    const year = header('year', local(2026, 1, 1, 0), local(2026, 12, 31, 0));
    expect(format(year, 'en')).toBe('2026');
    expect(format(year, 'pt')).toBe('2026');
  });

  it('formats months', () => {
    const month = header('month', local(2026, 12, 1, 0), local(2026, 12, 31, 0));
    expect(format(month, 'en')).toBe('December 2026');
    expect(format(month, 'pt')).toBe('Dezembro de 2026');
  });

  it('formats weeks', () => {
    const week = header('week', local(2026, 11, 30, 0), local(2026, 12, 6, 0));
    expect(format(week, 'en')).toBe('Nov 30 – Dec 6');
    expect(format(week, 'pt')).toBe('30 nov – 6 dez');
  });

  it('adds the year to week ends outside the current year', () => {
    const week = header('week', local(2025, 12, 29, 0), local(2026, 1, 4, 0));
    expect(format(week, 'en')).toBe('Dec 29, 2025 – Jan 4');
    expect(format(week, 'pt')).toBe('29 dez 2025 – 4 jan');
  });

  it('formats days', () => {
    expect(format(header('day', local(2026, 12, 6, 0)), 'en')).toBe('Today');
    expect(format(header('day', local(2026, 12, 6, 0)), 'pt')).toBe('Hoje');
    expect(format(header('day', local(2026, 12, 5, 0)), 'en')).toBe('Yesterday');
    expect(format(header('day', local(2026, 12, 5, 0)), 'pt')).toBe('Ontem');
    expect(format(header('day', local(2026, 12, 3, 0)), 'en')).toBe('Thursday, December 3');
    expect(format(header('day', local(2026, 12, 3, 0)), 'pt')).toBe('Quinta-feira, 3 de dezembro');
    expect(format(header('day', local(2025, 12, 3, 0)), 'en')).toBe('Wednesday, December 3, 2025');
    expect(format(header('day', local(2025, 12, 3, 0)), 'pt')).toBe(
      'Quarta-feira, 3 de dezembro de 2025'
    );
  });

  it('formats the undated header', () => {
    expect(format(header('year', null), 'en')).toBe('No date');
    expect(format(header('year', null), 'pt')).toBe('Sem data');
  });
});
