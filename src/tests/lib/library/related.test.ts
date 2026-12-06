import { getRelatedItems, getRelatedItemsForDisplay } from '@/lib/library/related';
import type { ArticleItem, NoteItem, QuoteItem } from '@/lib/library/types';

const article: ArticleItem = {
  id: 'article',
  type: 'article',
  title: 'Article',
  url: 'https://example.com',
  origin: 'example.com',
  thumbnail: '',
  version: 1,
  createdAt: '',
  updatedAt: '',
};
const note: NoteItem = {
  id: 'note',
  type: 'note',
  text: 'Selected passage',
  linkedItemId: article.id,
  version: 1,
  createdAt: '',
  updatedAt: '',
};
const quote: QuoteItem = { ...note, id: 'quote', type: 'quote' };

it('includes source-linked notes and quotes for display without adding manual relationships', () => {
  const items = [article, note, quote];
  expect(getRelatedItemsForDisplay(article, items)).toEqual([note, quote]);
  expect(getRelatedItems(article, items)).toEqual([]);
  expect(article).not.toHaveProperty('relatedItemIds');
});

it('deduplicates source links with incoming and outgoing manual relationships', () => {
  const current = { ...article, relatedItemIds: [note.id, article.id, 'missing'] };
  const linkedQuote = { ...quote, relatedItemIds: [article.id] };
  expect(getRelatedItemsForDisplay(current, [current, note, linkedQuote])).toEqual([
    note,
    linkedQuote,
  ]);
});

it('excludes unrelated notes, self-links and references to other sources', () => {
  const unrelated = { ...note, linkedItemId: 'other' };
  expect(getRelatedItemsForDisplay(article, [article, unrelated])).toEqual([]);
  expect(getRelatedItemsForDisplay(note, [note, { ...quote, linkedItemId: note.id }])).toEqual([]);
});

it('keeps a manual relationship after the note source is removed', () => {
  const current = { ...article, relatedItemIds: [note.id] };
  const unlinkedNote = { ...note, linkedItemId: undefined };
  expect(getRelatedItemsForDisplay(current, [current, unlinkedNote])).toEqual([unlinkedNote]);
});
