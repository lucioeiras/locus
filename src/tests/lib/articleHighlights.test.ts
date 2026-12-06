import {
  HIGHLIGHT_COLORS,
  applyHighlight,
  highlightFill,
  parseArticleHighlights,
  readerPlainText,
  reanchorHighlights,
  removeHighlight,
  normalizeArticleBlocks,
  type ArticleHighlight,
} from '@/lib/articleHighlights';
import { parseArticleMarkdown, serializeArticleMarkdown } from '@/lib/library/articleMarkdown';
import type { ArticleReadingBlock } from '@/lib/library/types';

const text = (value: string, type: ArticleReadingBlock['type'] = 'paragraph') =>
  ({ type, children: [{ type: 'text', text: value }] }) as ArticleReadingBlock;

const PLAIN = 'abcdefghijklmnop';

function hl(
  id: string,
  start: number,
  end: number,
  color: ArticleHighlight['color'] = 'yellow',
  plain = PLAIN
): ArticleHighlight {
  return { id, color, start, end, text: plain.slice(start, end), createdAt: '2026-12-06' };
}

describe('readerPlainText', () => {
  it('joins text blocks with newlines and skips images', () => {
    expect(
      readerPlainText([
        text('Ab'),
        { type: 'image', src: 'https://x.test/a.png', children: [] },
        text('Cd', 'listItem'),
        {
          type: 'heading',
          children: [{ type: 'strong', children: [{ type: 'text', text: 'E' }] }],
        },
      ])
    ).toBe('Ab\nCd\nE');
  });
});

describe('applyHighlight', () => {
  it('adds to an empty list', () => {
    const next = hl('n', 1, 3);
    expect(applyHighlight([], next, PLAIN)).toEqual([next]);
  });

  it('splits an existing highlight that fully contains the new one', () => {
    const result = applyHighlight([hl('a', 0, 10, 'blue')], hl('n', 2, 6), PLAIN);
    expect(result).toEqual([hl('a', 0, 2, 'blue'), hl('n', 2, 6), hl('n-r', 6, 10, 'blue')]);
  });

  it('removes highlights fully covered by the new one', () => {
    expect(applyHighlight([hl('a', 2, 6, 'blue')], hl('n', 0, 10), PLAIN)).toEqual([
      hl('n', 0, 10),
    ]);
  });

  it('replaces the color of an identical range', () => {
    expect(applyHighlight([hl('a', 2, 6, 'blue')], hl('n', 2, 6, 'pink'), PLAIN)).toEqual([
      hl('n', 2, 6, 'pink'),
    ]);
  });

  it('trims a partially overlapped highlight', () => {
    expect(applyHighlight([hl('a', 0, 5, 'blue')], hl('n', 4, 8), PLAIN)).toEqual([
      hl('a', 0, 4, 'blue'),
      hl('n', 4, 8),
    ]);
  });

  it('keeps unrelated highlights sorted by start', () => {
    expect(applyHighlight([hl('b', 10, 12)], hl('n', 1, 3), PLAIN).map((h) => h.id)).toEqual([
      'n',
      'b',
    ]);
  });
});

it('removes a highlight by id', () => {
  expect(removeHighlight([hl('a', 0, 2), hl('b', 3, 5)], 'a')).toEqual([hl('b', 3, 5)]);
});

describe('reanchorHighlights', () => {
  it('keeps highlights whose text still matches', () => {
    const list = [hl('a', 2, 5)];
    expect(reanchorHighlights(list, PLAIN)).toEqual(list);
  });

  it('moves a highlight to where its text now is', () => {
    const moved = `12345${PLAIN}`;
    expect(reanchorHighlights([hl('a', 2, 5)], moved)).toEqual([
      { ...hl('a', 2, 5), start: 7, end: 10 },
    ]);
  });

  it('picks the occurrence nearest to the old position', () => {
    const plain = 'cat dog cat dog cat';
    const original = { ...hl('a', 0, 3), text: 'dog', start: 13, end: 16 };
    expect(reanchorHighlights([original], plain)[0].start).toBe(12);
  });

  it('omits highlights whose text is gone', () => {
    expect(reanchorHighlights([{ ...hl('a', 0, 3), text: 'zzz' }], PLAIN)).toEqual([]);
  });
});

describe('parseArticleHighlights', () => {
  it('drops invalid entries and keeps valid ones', () => {
    const valid = hl('a', 0, 3);
    expect(
      parseArticleHighlights([
        valid,
        { ...valid, id: 'b', color: 'gold' },
        { ...valid, id: 'c', start: 3, end: 3 },
        { ...valid, id: 'd', start: -1 },
        { ...valid, id: 'e', text: '' },
        'nope',
      ])
    ).toEqual([valid]);
  });

  it('returns undefined for non-arrays and empty results', () => {
    expect(parseArticleHighlights('x')).toBeUndefined();
    expect(parseArticleHighlights([])).toBeUndefined();
  });
});

describe('colors', () => {
  it('lists the eight colors in order', () => {
    expect(HIGHLIGHT_COLORS).toEqual([
      'yellow',
      'orange',
      'red',
      'pink',
      'purple',
      'blue',
      'teal',
      'green',
    ]);
  });

  it('derives a translucent fill per theme', () => {
    expect(highlightFill('yellow', false)).toBe('#FFEFA0B3');
    expect(highlightFill('yellow', true)).toBe('#FACC1559');
  });
});

describe('normalizeArticleBlocks', () => {
  const raw: ArticleReadingBlock[] = [
    {
      type: 'paragraph',
      children: [
        { type: 'text', text: 'Highlighted across\n      a source line ' },
        { type: 'strong', children: [{ type: 'text', text: 'break' }] },
      ],
    },
    { type: 'heading', level: 2, children: [{ type: 'text', text: 'Next' }] },
  ];

  it('gives a fresh extraction the same text it has after reopening', () => {
    const normalized = normalizeArticleBlocks(raw);
    const reopened = parseArticleMarkdown(serializeArticleMarkdown(raw));
    expect(readerPlainText(normalized)).toBe(readerPlainText(reopened));
    expect(normalizeArticleBlocks(normalized)).toEqual(normalized);
  });

  it('keeps a highlight made on a fresh extraction anchored after reopening', () => {
    const plain = readerPlainText(normalizeArticleBlocks(raw));
    const start = plain.indexOf('across');
    const highlight = {
      ...hl('a', 0, 1),
      start,
      end: start + 'across a source'.length,
      text: plain.slice(start, start + 'across a source'.length),
    };
    const reopened = readerPlainText(parseArticleMarkdown(serializeArticleMarkdown(raw)));
    expect(reanchorHighlights([highlight], reopened)).toHaveLength(1);
  });
});
