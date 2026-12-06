import { READER_HEADER_HEIGHT, readerTopPadding } from '@/lib/articleReaderLayout';

it('adds the safe-area inset to the base padding', () => {
  expect(readerTopPadding(47)).toBe(77);
  expect(readerTopPadding(0)).toBe(30);
});

it('never returns NaN when the inset is missing, e.g. during a hot reload', () => {
  expect(readerTopPadding(undefined)).toBe(30);
  expect(readerTopPadding(Number.NaN)).toBe(30);
  expect(readerTopPadding(-5)).toBe(30);
});

it('reserves room for the header buttons', () => {
  expect(READER_HEADER_HEIGHT).toBe(52);
});
