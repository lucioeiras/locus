import { parseArticleMarkdown, serializeArticleMarkdown } from '@/lib/library/articleMarkdown';

it('drops empty image links left by older Reading Mode extraction', () => {
  expect(parseArticleMarkdown('Before [](https://example.com/photo.jpg) after')).toEqual([
    {
      type: 'paragraph',
      children: [
        { type: 'text', text: 'Before ' },
        { type: 'text', text: ' after' },
      ],
    },
  ]);
});

it('does not serialize links with no visible label', () => {
  expect(
    serializeArticleMarkdown([
      {
        type: 'paragraph',
        children: [{ type: 'link', href: 'https://example.com/photo.jpg', children: [] }],
      },
    ])
  ).toBe('');
});
