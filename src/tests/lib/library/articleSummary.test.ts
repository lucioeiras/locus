import {
  articleContentId,
  articleSummaryText,
  parseArticleSummary,
} from '@/lib/library/articleSummary';
import { parseItem } from '@/lib/library/parse';

it('extracts nested text and excludes image captions and URLs', () => {
  expect(
    articleSummaryText([
      { type: 'heading', children: [{ type: 'text', text: 'Heading' }] },
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'Read ' },
          {
            type: 'strong',
            children: [
              {
                type: 'link',
                href: 'https://example.com',
                children: [{ type: 'text', text: 'this' }],
              },
            ],
          },
        ],
      },
      { type: 'image', src: 'https://example.com/image', alt: 'caption', children: [] },
    ])
  ).toBe('Heading\n\nRead this');
});

it('changes identity when any source content changes', () => {
  expect(articleContentId('article')).toBe(articleContentId('article'));
  expect(articleContentId('article')).not.toBe(articleContentId('Article'));
});

const valid = {
  points: ['First', 'Second', 'Third'],
  language: 'pt',
  contentId: articleContentId('text'),
};
it.each([
  null,
  { ...valid, points: [] },
  { ...valid, points: ['a', 'a', 'b'] },
  { ...valid, points: ['a', ' ', 'b'] },
  { ...valid, points: ['a', 1, 'b'] },
  { ...valid, points: ['a', 'b', 'c'.repeat(301)] },
  { ...valid, points: ['a', 'b', 'c', 'd', 'e', 'f'] },
  { ...valid, language: 'xx' },
  { ...valid, contentId: '../private' },
])('discards invalid persisted summaries: %p', (value) => {
  expect(parseArticleSummary(value)).toBeUndefined();
});

it('keeps legacy article JSON valid and validates summaries without losing the article', () => {
  const article = {
    id: 'a',
    createdAt: '2026-01-01',
    type: 'article',
    title: 'Title',
    url: 'https://example.com',
    thumbnail: 'image.jpg',
  };
  expect(parseItem(article)).not.toHaveProperty('aiSummary');
  expect(parseItem({ ...article, aiSummary: valid })).toHaveProperty('aiSummary', valid);
  expect(parseItem({ ...article, aiSummary: { points: 'invalid' } })).not.toHaveProperty(
    'aiSummary'
  );
});
