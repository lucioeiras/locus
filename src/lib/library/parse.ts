import { parseArticleHighlights } from '@/lib/articleHighlights';
import { parseArticleSummary } from './articleSummary';
import { decodeHTML } from 'entities';
import { validDate } from './activity';
import {
  ITEM_TYPES,
  type LibraryItem,
  type LibraryItemType,
  type ArticleReadingBlock,
  type ArticleReadingInline,
} from './types';
import { parseAudioWaveform } from './audioWaveform';
import { normalizeRelatedIds } from './related';
import { ARCHIVED_TAG } from './archive';

/**
 * Lightweight runtime validation for item JSON. Files on disk can be edited by
 * hand or synced from other devices, so never trust their shape.
 *
 * Returns the item or throws an Error describing what is wrong.
 */
/** Consumption-tracking fields removed in 12/2026. Old files may still carry them. */
export const LEGACY_TRACKING_FIELDS = [
  'progressStatus',
  'completedAt',
  'review',
  'readingLogs',
  'playLogs',
] as const;
const LEGACY_SEASON_FIELDS: string[] = ['progressStatus', 'completedAt', 'review'];

/** Returns a TV show season without the removed status and review fields. */
export function stripLegacySeasonFields<T extends object>(season: T): T {
  return Object.fromEntries(
    Object.entries(season).filter(([key]) => !LEGACY_SEASON_FIELDS.includes(key))
  ) as T;
}

export function parseItem(raw: unknown): LibraryItem {
  if (!isObject(raw)) throw new Error('not a JSON object');

  const { id, type, createdAt } = raw;
  if (typeof id !== 'string' || !id) throw new Error('missing "id"');
  if (typeof type !== 'string' || !ITEM_TYPES.includes(type as LibraryItemType)) {
    throw new Error(`unknown "type": ${String(type)}`);
  }
  if (typeof createdAt !== 'string') throw new Error('missing "createdAt"');

  const required = REQUIRED_FIELDS[type as LibraryItemType];
  for (const field of required) {
    if (typeof raw[field] !== 'string' || !raw[field]) {
      throw new Error(`"${type}" item is missing "${field}"`);
    }
  }

  const item: Record<string, unknown> = {
    version: 1,
    updatedAt: createdAt,
    ...raw,
  };

  for (const key of LEGACY_TRACKING_FIELDS) delete item[key];

  const relatedIds = normalizeRelatedIds(item.relatedItemIds, id);
  if (relatedIds.length) item.relatedItemIds = relatedIds;
  else delete item.relatedItemIds;

  if (typeof item.title === 'string') {
    item.title = decodeHTML(item.title);
  }
  if (typeof item.siteTitle === 'string') {
    item.siteTitle = decodeHTML(item.siteTitle);
  }
  if (typeof item.description === 'string') {
    item.description = decodeHTML(item.description);
  }
  if (typeof item.origin === 'string') {
    item.origin = decodeHTML(item.origin);
  }
  if (typeof item.text === 'string') {
    item.text = decodeHTML(item.text);
  }
  if (typeof item.note === 'string') {
    item.note = decodeHTML(item.note);
  }
  if (typeof item.pinnedAt !== 'string' || !validDate(item.pinnedAt)) {
    delete item.pinnedAt;
  }
  if (typeof item.archivedAt !== 'string' || !validDate(item.archivedAt)) {
    delete item.archivedAt;
    if (Array.isArray(item.tags)) {
      const tags = item.tags.filter((tag) => tag !== ARCHIVED_TAG);
      if (tags.length) item.tags = tags;
      else delete item.tags;
    }
  } else {
    const tags = Array.isArray(item.tags) ? item.tags.filter((tag) => tag !== ARCHIVED_TAG) : [];
    item.tags = [...tags, ARCHIVED_TAG];
  }
  if (item.type === 'note' || item.type === 'quote') {
    if (typeof item.linkedItemId !== 'string' || !item.linkedItemId) {
      delete item.linkedItemId;
    }
  }
  if (item.type === 'article') {
    const summary = parseArticleSummary(item.aiSummary);
    if (summary) item.aiSummary = summary;
    else delete item.aiSummary;
    if (item.readingContentFile !== `${id}.md`) delete item.readingContentFile;
    const highlights = parseArticleHighlights(item.readingHighlights);
    if (highlights) item.readingHighlights = highlights;
    else delete item.readingHighlights;
    if (typeof item.author === 'string' && item.author.trim()) {
      item.author = decodeHTML(item.author.trim().slice(0, 500));
    } else {
      delete item.author;
    }
    if (typeof item.publishedAt === 'string' && item.publishedAt.trim()) {
      item.publishedAt = item.publishedAt.trim().slice(0, 100);
    } else {
      delete item.publishedAt;
    }
    const hadLegacyText =
      Array.isArray(item.readingContent) &&
      item.readingContent.some((entry) => typeof entry === 'string');
    const readingContent = parseArticleReadingContent(item.readingContent);
    if (readingContent) {
      item.readingContent = readingContent;
      item.readingContentVersion = hadLegacyText ? 1 : 2;
    } else {
      delete item.readingContent;
      if (
        item.readingContentFile !== `${id}.md` ||
        ![2, 3, 4, 5].includes(Number(item.readingContentVersion))
      ) {
        delete item.readingContentVersion;
      }
    }
  }
  if (item.type === 'image') {
    if (Array.isArray(item.images)) {
      const images = item.images
        .filter((image): image is string => typeof image === 'string' && !!image)
        .slice(0, 10);
      if (images.length > 1) item.images = images;
      else delete item.images;
    } else {
      delete item.images;
    }
  }
  if (item.type === 'quote') {
    if (typeof item.author === 'string') {
      item.author = decodeHTML(item.author);
    } else {
      delete item.author;
    }
  }
  if (item.type === 'book') {
    if (Array.isArray(item.authors)) {
      item.authors = item.authors.map((a) => (typeof a === 'string' ? decodeHTML(a) : String(a)));
    } else {
      item.authors = [];
    }
    if (typeof item.publisher === 'string') {
      item.publisher = decodeHTML(item.publisher);
    }
  }
  if (item.type === 'music') {
    if (typeof item.artist === 'string') {
      item.artist = decodeHTML(item.artist);
    }
    if (typeof item.album === 'string') {
      item.album = decodeHTML(item.album);
    }
    if (typeof item.genre === 'string') {
      item.genre = decodeHTML(item.genre);
    }
  }
  if (item.type === 'movie') {
    if (typeof item.originalTitle === 'string') {
      item.originalTitle = decodeHTML(item.originalTitle);
    }
    if (typeof item.overview === 'string') {
      item.overview = decodeHTML(item.overview);
    }
    if (typeof item.director === 'string') {
      item.director = decodeHTML(item.director);
    }
    if (Array.isArray(item.genres)) {
      item.genres = item.genres.map((g) => (typeof g === 'string' ? decodeHTML(g) : String(g)));
    }
    if (Array.isArray(item.cast)) {
      item.cast = item.cast
        .filter((person): person is Record<string, unknown> => isObject(person))
        .map((person) => ({
          ...person,
          name: typeof person.name === 'string' ? decodeHTML(person.name) : '',
          ...(typeof person.character === 'string'
            ? { character: decodeHTML(person.character) }
            : {}),
        }));
    }
  }
  if (item.type === 'tvshow') {
    if (typeof item.originalTitle === 'string') item.originalTitle = decodeHTML(item.originalTitle);
    if (typeof item.overview === 'string') item.overview = decodeHTML(item.overview);
    if (Array.isArray(item.genres)) {
      item.genres = item.genres.map((genre) =>
        typeof genre === 'string' ? decodeHTML(genre) : String(genre)
      );
    }
    item.seasons = Array.isArray(item.seasons)
      ? item.seasons
          .filter(
            (season): season is Record<string, unknown> =>
              isObject(season) &&
              Number.isInteger(season.seasonNumber) &&
              typeof season.name === 'string'
          )
          .map((season) => ({
            ...stripLegacySeasonFields(season),
            name: decodeHTML(season.name as string),
            ...(typeof season.overview === 'string'
              ? { overview: decodeHTML(season.overview) }
              : {}),
          }))
      : [];
  }
  if (item.type === 'game') {
    if (typeof item.description === 'string') {
      item.description = decodeHTML(item.description);
    }
    if (Array.isArray(item.platforms)) {
      item.platforms = item.platforms.map((p) =>
        typeof p === 'string' ? decodeHTML(p) : String(p)
      );
    }
    if (Array.isArray(item.genres)) {
      item.genres = item.genres.map((g) => (typeof g === 'string' ? decodeHTML(g) : String(g)));
    }
    if (Array.isArray(item.developers)) {
      item.developers = item.developers.map((d) =>
        typeof d === 'string' ? decodeHTML(d) : String(d)
      );
    }
    if (Array.isArray(item.publishers)) {
      item.publishers = item.publishers.map((p) =>
        typeof p === 'string' ? decodeHTML(p) : String(p)
      );
    }
  }
  if (item.type === 'audio') {
    const waveform = parseAudioWaveform(item.waveform);
    if (waveform) item.waveform = waveform;
    else delete item.waveform;
    if (typeof item.transcript === 'string') {
      item.transcript = decodeHTML(item.transcript);
    } else {
      delete item.transcript;
    }
  }

  return item as unknown as LibraryItem;
}

function parseArticleReadingContent(value: unknown): ArticleReadingBlock[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const blocks: ArticleReadingBlock[] = [];
  for (const entry of value.slice(0, 5000)) {
    // Keep compatibility with article text saved by the first Reading Mode version.
    if (typeof entry === 'string') {
      if (entry.trim()) {
        blocks.push({ type: 'paragraph', children: [{ type: 'text', text: entry }] });
      }
      continue;
    }
    if (!isObject(entry)) continue;
    const type = entry.type;
    if (
      !['paragraph', 'heading', 'listItem', 'blockquote', 'code', 'image'].includes(String(type))
    ) {
      continue;
    }
    if (type === 'image' && typeof entry.src === 'string' && /^https?:\/\//i.test(entry.src)) {
      blocks.push({
        type: 'image',
        src: entry.src,
        ...(typeof entry.alt === 'string' ? { alt: entry.alt.slice(0, 2000) } : {}),
        children: [],
      });
      continue;
    }
    if (type === 'image') continue;
    const children = parseArticleReadingInline(entry.children);
    if (!children.length) continue;
    const block: ArticleReadingBlock = {
      type: type as ArticleReadingBlock['type'],
      children,
    };
    if (block.type === 'heading' && [1, 2, 3, 4].includes(Number(entry.level))) {
      block.level = Number(entry.level) as 1 | 2 | 3 | 4;
    }
    if (block.type === 'listItem') block.ordered = entry.ordered === true;
    blocks.push(block);
  }
  return blocks.length ? blocks : undefined;
}

function parseArticleReadingInline(value: unknown, depth = 0): ArticleReadingInline[] {
  if (!Array.isArray(value) || depth > 12) return [];
  return value.slice(0, 10000).flatMap((entry): ArticleReadingInline[] => {
    if (!isObject(entry)) return [];
    if (entry.type === 'text' && typeof entry.text === 'string') {
      return [{ type: 'text', text: entry.text.slice(0, 100000) }];
    }
    if (
      entry.type === 'link' &&
      typeof entry.href === 'string' &&
      /^https?:\/\//i.test(entry.href)
    ) {
      const children = parseArticleReadingInline(entry.children, depth + 1);
      return children.length ? [{ type: 'link', href: entry.href, children }] : [];
    }
    if (entry.type === 'strong' || entry.type === 'emphasis' || entry.type === 'code') {
      const children = parseArticleReadingInline(entry.children, depth + 1);
      return children.length ? [{ type: entry.type, children }] : [];
    }
    return [];
  });
}

const REQUIRED_FIELDS: Record<LibraryItemType, string[]> = {
  note: ['text'],
  quote: ['text'],
  image: ['image'],
  pdf: ['pdf'],
  video: ['video'],
  audio: ['audio'],
  link: ['url', 'siteTitle', 'favicon'],
  article: ['url', 'title', 'thumbnail'],
  youtube: ['url', 'title', 'thumbnail'],
  tiktok: ['url', 'title', 'thumbnail'],
  tweet: ['author', 'avatar', 'text'],
  reddit: ['subreddit', 'subredditAvatar', 'title'],
  book: ['isbn', 'title'],
  music: ['title', 'artist', 'cover'],
  movie: ['title', 'poster'],
  tvshow: ['title', 'poster'],
  game: ['title', 'cover'],
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
