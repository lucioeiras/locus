import type { ArticleReadingBlock, ArticleReadingInline, ArticleSummary } from './types';

const inlineText = (nodes: ArticleReadingInline[]): string =>
  nodes.map((node) => (node.type === 'text' ? node.text : inlineText(node.children))).join('');

export function articleSummaryText(blocks: ArticleReadingBlock[] = []): string {
  return blocks
    .filter((block) => block.type !== 'image')
    .map((block) => inlineText(block.children).trim())
    .filter(Boolean)
    .join('\n\n');
}

/** Content identity only; never used as a security primitive. */
export function articleContentId(text: string): string {
  let first = 2166136261;
  let second = 5381;
  for (let index = 0; index < text.length; index += 1) {
    first = Math.imul(first ^ text.charCodeAt(index), 16777619);
    second = Math.imul(second, 33) ^ text.charCodeAt(index);
  }
  return `${text.length}-${(first >>> 0).toString(16)}-${(second >>> 0).toString(16)}`;
}

export function parseSummaryPoints(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length < 3 || value.length > 5) return undefined;
  if (value.some((point) => typeof point !== 'string' || !point.trim() || point.length > 300))
    return undefined;
  const points = value.map((point: string) => point.trim());
  return new Set(points).size === points.length ? points : undefined;
}

export function parseArticleSummary(value: unknown): ArticleSummary | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const summary = value as Record<string, unknown>;
  const points = parseSummaryPoints(summary.points);
  if (
    !points ||
    (summary.language !== 'pt' && summary.language !== 'en') ||
    typeof summary.contentId !== 'string' ||
    summary.contentId.length > 64 ||
    !/^\d+-[a-f0-9]{1,8}-[a-f0-9]{1,8}$/.test(summary.contentId)
  )
    return undefined;
  return { points, language: summary.language as 'pt' | 'en', contentId: summary.contentId };
}
