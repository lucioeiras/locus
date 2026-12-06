import type { ArticleReadingInline, LibraryItem } from '@/lib/library/types';
import { generateAutoTagsAsync, normalizeTag, type AutoTagInput } from '@/lib/tags/autoTags';
import type { TagFailure } from './tagErrors';
import type { TagGenerationStatus } from './externalTags';
import type { AIProvider } from './tagSettings';
import { createReviewRateLimit, type CardReviewWait } from './reviewRateLimit';

export type CardReviewProgress = {
  total: number;
  completed: number;
  updated: number;
  skipped: number;
  failed: number;
};
export type CardReviewFailure = TagFailure & { itemId: string; title?: string; position: number };
export type CardReviewResult = CardReviewProgress & {
  cancelled: boolean;
  failures?: CardReviewFailure[];
  /** Complete retry IDs, independent of the five visible diagnostic entries. */
  failedItemIds?: string[];
  remainingItemIds?: string[];
  error?: TagGenerationStatus | 'storage';
};
const inlineText = (nodes: ArticleReadingInline[]): string =>
  nodes.map((node) => ('text' in node ? node.text : inlineText(node.children))).join('');

/** Uses saved text only. Only image cards include visual inputs, never covers or attachments. */
export function cardTagInput(item: LibraryItem, existingTags: string[]): AutoTagInput {
  const input: AutoTagInput = {
    title: 'title' in item ? item.title : undefined,
    note: item.note,
    type: item.type,
    existingTags,
  };
  if ('url' in item) input.url = item.url;
  if ('text' in item) input.text = item.text;
  if ('author' in item) input.author = item.author;
  switch (item.type) {
    case 'image':
      input.images = (item.images?.length ? item.images : [item.image])
        .slice(0, 10)
        .map((uri) => ({ uri }));
      break;
    case 'article':
      input.origin = item.origin;
      input.text = item.readingContent
        ?.filter((block) => block.type !== 'image')
        .map((block) => inlineText(block.children))
        .join('\n');
      break;
    case 'link':
      input.title = item.title || item.siteTitle;
      input.text = item.description;
      break;
    case 'book':
      input.author = item.authors.join(', ');
      input.text = item.description;
      break;
    case 'movie':
    case 'tvshow':
      input.text = [item.overview, item.genres?.join(', ')].filter(Boolean).join('\n');
      break;
    case 'music':
      input.author = item.artist;
      input.text = [item.album, item.genre].filter(Boolean).join('\n');
      break;
    case 'game':
      input.text = [item.description, item.genres?.join(', '), item.platforms?.join(', ')]
        .filter(Boolean)
        .join('\n');
      break;
    case 'audio':
      input.text = item.transcript;
      break;
    case 'reddit':
      input.subreddit = item.subreddit;
      break;
  }
  return input;
}

export function reviewedTags(
  item: LibraryItem,
  suggestions: string[]
): { tags: string[]; autoTags: string[] } {
  const previousAuto = new Set(item.autoTags ?? []);
  const manual = (item.tags ?? []).filter((tag) => !previousAuto.has(tag));
  const seen = new Set(manual.map(normalizeTag));
  const autoTags: string[] = [];
  for (const suggestion of suggestions) {
    const normalized = normalizeTag(suggestion);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    autoTags.push(suggestion);
  }
  return { tags: [...manual, ...autoTags], autoTags };
}

/** Runs once per snapshot, with one inference and one write at a time. */
export async function reviewCards(options: {
  items: LibraryItem[];
  existingTags: string[];
  signal: AbortSignal;
  analyzeImages: boolean;
  provider?: AIProvider;
  getCurrentItem: (id: string) => LibraryItem | undefined;
  update: (item: LibraryItem, updates: { tags: string[]; autoTags: string[] }) => Promise<unknown>;
  onProgress: (progress: CardReviewProgress) => void;
  onFailure?: (failure: CardReviewFailure) => void;
  onWait?: (wait: CardReviewWait | null) => void;
}): Promise<CardReviewResult> {
  const { signal } = options;
  const rateLimit = createReviewRateLimit(options.provider, signal, options.onWait);
  const progress = { total: options.items.length, completed: 0, updated: 0, skipped: 0, failed: 0 };
  const existing = [...options.existingTags];
  const failures: CardReviewFailure[] = [];
  const failedItemIds = new Set<string>();
  const remainingItemIds = new Set(options.items.map((item) => item.id));
  const recordFailure = (item: LibraryItem, position: number, detail: TagFailure) => {
    failedItemIds.add(item.id);
    if (failures.length >= 5) return;
    const title =
      ('title' in item ? item.title : undefined) ||
      (item.type === 'link' ? item.siteTitle : undefined);
    const failure = { ...detail, itemId: item.id, title: title?.slice(0, 120), position };
    failures.push(failure);
    options.onFailure?.(failure);
  };
  let error: TagGenerationStatus | 'storage' | undefined;
  options.onProgress({ ...progress });
  for (const [index, original] of options.items.entries()) {
    if (signal.aborted) break;
    const before = options.getCurrentItem(original.id);
    if (!before || JSON.stringify(before) !== JSON.stringify(original)) {
      remainingItemIds.delete(original.id);
      progress.skipped += 1;
      progress.completed += 1;
      options.onProgress({ ...progress });
      continue;
    }
    const input = cardTagInput(original, existing);
    if (
      ![
        input.title,
        input.text,
        input.note,
        input.url,
        input.author,
        input.origin,
        input.subreddit,
      ].some((value) => value?.trim()) &&
      !(options.analyzeImages && input.images?.length)
    ) {
      remainingItemIds.delete(original.id);
      progress.skipped += 1;
      progress.completed += 1;
      options.onProgress({ ...progress });
      continue;
    }
    let failure: TagGenerationStatus | undefined;
    let diagnostic: TagFailure | undefined;
    let writing = false;
    let changed = false;
    try {
      let suggestions: string[] = [];
      for (let attempt = 0; ; attempt += 1) {
        await rateLimit.beforeRequest();
        const current = options.getCurrentItem(original.id);
        if (!current || JSON.stringify(current) !== JSON.stringify(original)) {
          changed = true;
          break;
        }
        failure = undefined;
        diagnostic = undefined;
        suggestions = await generateAutoTagsAsync({
          ...input,
          signal,
          requireAI: true,
          onFailure: (detail) => {
            diagnostic = detail;
            failure = detail.code;
          },
          onStatus: (status) => {
            if (!['idle', 'waiting', 'generating'].includes(status)) failure = status;
          },
        });
        if (
          signal.aborted ||
          !(await rateLimit.retry(
            diagnostic ?? (failure === 'limit' ? { code: 'limit' } : undefined),
            attempt
          ))
        )
          break;
      }
      if (signal.aborted) break;
      if (changed) progress.skipped += 1;
      else if (failure || !suggestions.length) {
        progress.failed += 1;
        recordFailure(
          original,
          index + 1,
          diagnostic ?? {
            code:
              failure && failure !== 'idle' && failure !== 'waiting' && failure !== 'generating'
                ? failure
                : 'no-tags',
          }
        );
        // Stop systemic failures instead of sending the whole library to a failing provider.
        if (failure && !['response', 'no-tags', 'image', 'refused'].includes(failure))
          error = failure;
      } else {
        const current = options.getCurrentItem(original.id);
        if (!current || JSON.stringify(current) !== JSON.stringify(original)) progress.skipped += 1;
        else {
          const updates = reviewedTags(current, suggestions);
          if (
            JSON.stringify(updates.tags) === JSON.stringify(current.tags ?? []) &&
            JSON.stringify(updates.autoTags) === JSON.stringify(current.autoTags ?? [])
          )
            progress.skipped += 1;
          else {
            if (signal.aborted) break;
            writing = true;
            await options.update(current, updates);
            progress.updated += 1;
            for (const tag of updates.tags) if (!existing.includes(tag)) existing.push(tag);
          }
        }
      }
    } catch {
      if (signal.aborted) break;
      progress.failed += 1;
      if (writing) error = 'storage';
      recordFailure(original, index + 1, { code: writing ? 'storage' : 'unknown' });
    }
    remainingItemIds.delete(original.id);
    progress.completed += 1;
    options.onProgress({ ...progress });
    if (error) break;
  }
  return {
    ...progress,
    cancelled: signal.aborted,
    error,
    failures,
    failedItemIds: [...failedItemIds],
    remainingItemIds: [...remainingItemIds],
  };
}
