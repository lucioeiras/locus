import {
  getLibraryActivity,
  localDayKey,
  matchesAddedDay,
  parseDayKey,
} from '@/lib/library/activity';
import type { BookItem, LibraryItem } from '@/lib/library/types';
const note = (createdAt: string): LibraryItem => ({
  id: createdAt,
  version: 1,
  type: 'note',
  text: 'test',
  createdAt,
  updatedAt: createdAt,
});
const book = (): BookItem => ({
  ...note('2026-01-01'),
  type: 'book',
  isbn: '123',
  title: 'Book',
  authors: [],
});

it('summarizes current cards and ignores invalid temporal data', () => {
  const items = [
    note('bad'),
    note(new Date(2026, 1, 1).toISOString()),
    note(new Date(2026, 1, 1, 12).toISOString()),
    book(),
  ];
  const result = getLibraryActivity(items);
  expect(result).toMatchObject({
    total: 4,
    activeDays: 2,
    byType: { note: 3, book: 1 },
  });
  expect(result.byDay['2026-02-01']).toBe(2);
  expect(result.firstSaved).toEqual(new Date('2026-01-01'));
  expect(getLibraryActivity([])).toMatchObject({ total: 0, firstSaved: null });
});
it('validates day keys, including leap years and invalid URL parameters', () => {
  expect(parseDayKey('2024-02-29')).not.toBeNull();
  for (const value of [
    '2026-02-29',
    '2026-02-31',
    '2026-13-01',
    '2026-00-01',
    '2026-1-1',
    '',
    ['2026-01-01'],
  ])
    expect(parseDayKey(value)).toBeNull();
});
it('filters by local day on either side of midnight and year boundaries', () => {
  const day = '2026-01-01';
  expect(matchesAddedDay(note(new Date(2026, 0, 1, 0).toISOString()), day)).toBe(true);
  expect(matchesAddedDay(note(new Date(2026, 0, 1, 23, 59).toISOString()), day)).toBe(true);
  expect(matchesAddedDay(note(new Date(2025, 11, 31, 23, 59).toISOString()), day)).toBe(false);
  expect(matchesAddedDay(note('invalid'), day)).toBe(false);
  expect(localDayKey(new Date(2024, 1, 29))).toBe('2024-02-29');
});
