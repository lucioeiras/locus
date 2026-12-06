import { additionLevel, getAdditionYears, getYearWeeks } from '@/lib/library/activity';
it('builds complete calendar years with locale week alignment', () => {
  const leap = getYearWeeks(2024, true).flat().filter(Boolean);
  expect(leap).toHaveLength(366);
  expect(new Set(leap).size).toBe(366);
  expect(leap).toContain('2024-02-29');
  expect(getYearWeeks(2023, false)[0][0]).toBe('2023-01-01');
  expect(getYearWeeks(2023, true)[0][6]).toBe('2023-01-01');
  expect(getYearWeeks(2023, true).flat().filter(Boolean)).toHaveLength(365);
});
it('uses fixed intensity levels and ignores invalid addition dates', () => {
  expect([0, 1, 2, 3, 4, 6, 7, 100].map(additionLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  expect(getAdditionYears({ '2020-02-29': 1, '2023-02-29': 2, invalid: 1 }, 2026)).toEqual([
    2026, 2020,
  ]);
});
