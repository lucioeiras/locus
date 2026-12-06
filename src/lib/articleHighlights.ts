import type { ArticleReadingBlock, ArticleReadingInline } from '@/lib/library/types';
import { parseArticleMarkdown, serializeArticleMarkdown } from '@/lib/library/articleMarkdown';

export type HighlightColor =
  'yellow' | 'orange' | 'red' | 'pink' | 'purple' | 'blue' | 'teal' | 'green';

export const HIGHLIGHT_COLORS: readonly HighlightColor[] = [
  'yellow',
  'orange',
  'red',
  'pink',
  'purple',
  'blue',
  'teal',
  'green',
];

export const HIGHLIGHT_SWATCHES: Record<HighlightColor, { light: string; dark: string }> = {
  yellow: { light: '#FFEFA0', dark: '#FACC15' },
  orange: { light: '#FFD3A8', dark: '#FB923C' },
  red: { light: '#FFBDB8', dark: '#F87171' },
  pink: { light: '#FFC7E2', dark: '#F472B6' },
  purple: { light: '#E2CFFB', dark: '#A78BFA' },
  blue: { light: '#BCDDFB', dark: '#60A5FA' },
  teal: { light: '#A8EEDF', dark: '#2DD4BF' },
  green: { light: '#C6F2B0', dark: '#4ADE80' },
};

export function isHighlightColor(value: unknown): value is HighlightColor {
  return typeof value === 'string' && (HIGHLIGHT_COLORS as readonly string[]).includes(value);
}

/** The stroke color painted behind the text: lighter in light mode, stronger in dark mode. */
export function highlightFill(color: HighlightColor, isDark: boolean): string {
  const swatch = HIGHLIGHT_SWATCHES[color];
  return isDark ? `${swatch.dark}59` : `${swatch.light}B3`;
}

/** Offsets are positions in the reader's text blocks, in rendered order. */
export type ArticleHighlight = {
  id: string;
  color: HighlightColor;
  start: number;
  end: number;
  text: string;
  createdAt: string;
};

function inlineText(nodes: ArticleReadingInline[]): string {
  return nodes
    .map((node) => (node.type === 'text' ? node.text : inlineText(node.children)))
    .join('');
}

export function blockText(block: ArticleReadingBlock): string {
  return inlineText(block.children);
}

/**
 * Gives freshly extracted blocks the text they will have once reloaded from the
 * article's Markdown file, so highlight offsets and text match across sessions.
 */
export function normalizeArticleBlocks(blocks: ArticleReadingBlock[]): ArticleReadingBlock[] {
  return blocks.length ? parseArticleMarkdown(serializeArticleMarkdown(blocks)) : blocks;
}

export function readerPlainText(blocks: ArticleReadingBlock[]): string {
  return blocks
    .filter((block) => block.type !== 'image')
    .map(blockText)
    .join('\n');
}

const byStart = (left: ArticleHighlight, right: ArticleHighlight) => left.start - right.start;

/** Paints `next` over the list: overlapped parts of older highlights take the new color. */
export function applyHighlight(
  list: ArticleHighlight[],
  next: ArticleHighlight,
  plainText: string
): ArticleHighlight[] {
  const fragment = (source: ArticleHighlight, id: string, start: number, end: number) => ({
    ...source,
    id,
    start,
    end,
    text: plainText.slice(start, end),
  });
  const result: ArticleHighlight[] = [];
  for (const current of list) {
    if (current.end <= next.start || current.start >= next.end) {
      result.push(current);
      continue;
    }
    if (current.start < next.start) {
      result.push(fragment(current, current.id, current.start, next.start));
    }
    if (current.end > next.end) {
      result.push(fragment(current, `${next.id}-r`, next.end, current.end));
    }
  }
  result.push(next);
  return result.filter((highlight) => highlight.end > highlight.start).sort(byStart);
}

export function removeHighlight(list: ArticleHighlight[], id: string): ArticleHighlight[] {
  return list.filter((highlight) => highlight.id !== id);
}

/** Finds each highlight's text again after the article was extracted anew. */
export function reanchorHighlights(
  list: ArticleHighlight[],
  plainText: string
): ArticleHighlight[] {
  return list.flatMap((highlight) => {
    if (plainText.slice(highlight.start, highlight.end) === highlight.text) return [highlight];
    let best = -1;
    for (let index = plainText.indexOf(highlight.text); index !== -1;) {
      if (best === -1 || Math.abs(index - highlight.start) < Math.abs(best - highlight.start)) {
        best = index;
      }
      index = plainText.indexOf(highlight.text, index + 1);
    }
    if (best === -1) return [];
    return [{ ...highlight, start: best, end: best + highlight.text.length }];
  });
}

const MAX_HIGHLIGHTS = 2000;
const MAX_HIGHLIGHT_TEXT = 20000;

export function parseArticleHighlights(value: unknown): ArticleHighlight[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const highlights: ArticleHighlight[] = [];
  for (const entry of value.slice(0, MAX_HIGHLIGHTS)) {
    if (!entry || typeof entry !== 'object') continue;
    const { id, color, start, end, text, createdAt } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || !id || !isHighlightColor(color)) continue;
    if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
    if ((start as number) < 0 || (end as number) <= (start as number)) continue;
    if (typeof text !== 'string' || !text || text.length > MAX_HIGHLIGHT_TEXT) continue;
    highlights.push({
      id,
      color,
      start: start as number,
      end: end as number,
      text,
      createdAt: typeof createdAt === 'string' ? createdAt : '',
    });
  }
  return highlights.length ? highlights.sort(byStart) : undefined;
}
