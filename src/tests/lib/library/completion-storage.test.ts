import {
  addTextItemToLibrary,
  addTvShowItemToLibrary,
  updateItemInLibrary,
  updateItemsInLibrary,
} from '@/lib/library/storage';
import { parseItem } from '@/lib/library/parse';
import type { ArticleItem } from '@/lib/library/types';
import { articleContentId } from '@/lib/library/articleSummary';
const mockFiles = new Map<string, string>();
let mockWriteFailure: ((name: string, text: string) => boolean) | undefined;

jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('@/lib/library/metadata', () => ({}));
jest.mock('@/lib/library/cache', () => ({
  upsertCachedItems: jest.fn(),
  clearSourceCache: jest.fn(),
}));
jest.mock('expo-file-system', () => {
  class File {
    name: string;
    lastModified = 100;
    constructor(...parts: unknown[]) {
      this.name = String(parts[parts.length - 1]);
    }
    get exists() {
      return mockFiles.has(this.name);
    }
    create() {
      mockFiles.set(this.name, '');
    }
    async text() {
      return mockFiles.get(this.name);
    }
    write(text: string) {
      if (mockWriteFailure?.(this.name, text)) throw new Error('write failed');
      mockFiles.set(this.name, text);
    }
    delete() {
      mockFiles.delete(this.name);
    }
  }
  return {
    File,
    Paths: { document: 'file:///library' },
    Directory: class {
      exists = true;
      uri = 'file:///library';
      list() {
        return [...mockFiles.keys()].map((name) => new File(name));
      }
    },
  };
});

const source = { kind: 'local' as const };
const original = {
  id: 'book',
  type: 'book',
  title: 'Book',
  isbn: '123',
  authors: [],
  version: 1,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
};
const read = () => JSON.parse(mockFiles.get('book.json')!);

it('persists an article summary alongside its Markdown and preserves unrelated fields', async () => {
  const raw = {
    ...original,
    id: 'article',
    type: 'article',
    url: 'https://example.com',
    thumbnail: 'image.jpg',
    origin: 'example.com',
    readingContentFile: 'article.md',
    readingContentVersion: 5,
    tags: ['manual'],
  };
  mockFiles.set('article.json', JSON.stringify(raw));
  mockFiles.set('article.md', 'Full article text');
  const summary = {
    language: 'en' as const,
    contentId: articleContentId('Full article text'),
    points: ['First', 'Second', 'Third'],
  };
  await updateItemInLibrary(
    source,
    'article',
    { aiSummary: summary },
    { article: { url: raw.url, contentId: summary.contentId } }
  );
  expect(JSON.parse(mockFiles.get('article.json')!)).toMatchObject({
    aiSummary: summary,
    tags: ['manual'],
    readingContentFile: 'article.md',
  });
  expect(mockFiles.get('article.md')).toBe('Full article text');
});

it('rejects stale summaries and cancelled writes without changing existing data', async () => {
  const raw = {
    ...original,
    id: 'article',
    type: 'article',
    url: 'https://example.com',
    thumbnail: 'image.jpg',
    readingContentFile: 'article.md',
    readingContentVersion: 5,
  };
  const json = JSON.stringify(raw);
  mockFiles.set('article.json', json);
  mockFiles.set('article.md', 'Changed article');
  await expect(
    updateItemInLibrary(
      source,
      'article',
      {
        aiSummary: {
          language: 'en',
          contentId: articleContentId('Old article'),
          points: ['a', 'b', 'c'],
        },
      },
      { article: { url: raw.url, contentId: articleContentId('Old article') } }
    )
  ).rejects.toThrow('Article content changed');
  const controller = new AbortController();
  controller.abort();
  await expect(
    updateItemInLibrary(source, 'article', { note: 'cancelled' }, { signal: controller.signal })
  ).rejects.toThrow();
  expect(mockFiles.get('article.json')).toBe(json);
});
beforeEach(() => {
  mockFiles.clear();
  mockFiles.set('book.json', JSON.stringify(original));
  jest.useFakeTimers().setSystemTime(new Date('2026-02-01T12:00:00.000Z'));
});
afterEach(() => jest.useRealTimers());

it('saves selected article text as a note with its source, including quoted passages', async () => {
  const text = '“First paragraph\n\nSecond paragraph”';
  const note = await addTextItemToLibrary(source, text, undefined, {
    linkedItemId: 'article',
    forceNote: true,
  });
  expect(note).toEqual(expect.objectContaining({ type: 'note', text, linkedItemId: 'article' }));
  expect(note).not.toHaveProperty('title');
  expect(note).not.toHaveProperty('tags');
  expect(JSON.parse(mockFiles.get(`${note.id}.json`)!)).toEqual(note);
  expect(mockFiles.get(`${note.id}.md`)).toBe(text);
});
it('drops legacy tracking fields from a card when it is edited for another reason', async () => {
  mockFiles.set(
    'book.json',
    JSON.stringify({
      ...original,
      progressStatus: 'completed',
      completedAt: '2026-01-05T12:00:00.000Z',
      review: { rating: 5, comments: 'Great' },
      readingLogs: [{ id: 'log', page: 100, date: '2026-02-01', createdAt: original.createdAt }],
    })
  );
  await updateItemInLibrary(source, 'book', { note: 'edit' });
  const saved = read();
  expect(saved.note).toBe('edit');
  for (const key of ['progressStatus', 'completedAt', 'review', 'readingLogs']) {
    expect(saved).not.toHaveProperty(key);
  }
});
it('preserves the current reading content version when saving extracted article content', async () => {
  mockFiles.set(
    'article.json',
    JSON.stringify({
      id: 'article',
      type: 'article',
      title: 'Article',
      url: 'https://example.com/article',
      origin: 'example.com',
      thumbnail: 'https://example.com/thumbnail.jpg',
      version: 1,
      createdAt: '2026-01-01T12:00:00.000Z',
      updatedAt: '2026-01-01T12:00:00.000Z',
    })
  );

  await updateItemInLibrary(source, 'article', {
    readingContent: [{ type: 'paragraph', children: [{ type: 'text', text: 'Article body' }] }],
    readingContentVersion: 5,
  } as Partial<ArticleItem>);

  const savedArticle = JSON.parse(mockFiles.get('article.json')!);
  expect(savedArticle.readingContentVersion).toBe(5);
  expect(savedArticle.readingContent).toBeUndefined();
  expect(savedArticle.readingContentFile).toBe('article.md');
});
it('creates TV shows with seasons as information only', async () => {
  mockFiles.clear();
  const show = await addTvShowItemToLibrary(source, {
    tmdbId: 9,
    title: 'Example show',
    poster: 'poster.jpg',
    seasons: [
      { seasonNumber: 0, name: 'Specials', episodeCount: 2 },
      { seasonNumber: 1, name: 'Season 1' },
    ],
  });
  expect(show).not.toHaveProperty('progressStatus');
  const saved = [...mockFiles.values()]
    .map((value) => JSON.parse(value))
    .find((item) => item.type === 'tvshow');
  expect(saved).not.toHaveProperty('progressStatus');
  expect(saved.seasons).toEqual([
    { seasonNumber: 0, name: 'Specials', episodeCount: 2 },
    { seasonNumber: 1, name: 'Season 1' },
  ]);
});
it('never writes season statuses or reviews when a TV show is created', async () => {
  mockFiles.clear();
  await addTvShowItemToLibrary(source, {
    tmdbId: 9,
    title: 'Example show',
    poster: 'poster.jpg',
    seasons: [
      { seasonNumber: 1, name: 'Season 1', progressStatus: 'want', review: { rating: 3 } },
    ] as unknown as Parameters<typeof addTvShowItemToLibrary>[1]['seasons'],
  });
  const saved = [...mockFiles.values()]
    .map((value) => JSON.parse(value))
    .find((item) => item.type === 'tvshow');
  expect(saved.seasons).toEqual([{ seasonNumber: 1, name: 'Season 1' }]);
});
it('drops legacy season statuses and reviews when a TV show is edited', async () => {
  mockFiles.set(
    'show.json',
    JSON.stringify({
      ...original,
      id: 'show',
      type: 'tvshow',
      tmdbId: 9,
      poster: 'poster.jpg',
      progressStatus: 'in-progress',
      seasons: [
        {
          seasonNumber: 1,
          name: 'Season 1',
          progressStatus: 'completed',
          completedAt: '2026-01-05T12:00:00.000Z',
          review: { rating: 4 },
        },
      ],
    })
  );
  await updateItemInLibrary(source, 'show', { tags: ['tv'] });
  const saved = JSON.parse(mockFiles.get('show.json')!);
  expect(saved).not.toHaveProperty('progressStatus');
  expect(saved.seasons).toEqual([{ seasonNumber: 1, name: 'Season 1' }]);
  expect(saved.tags).toEqual(['tv']);
});
it('rejects missing cards without changing the existing JSON', async () => {
  await expect(updateItemInLibrary(source, 'missing', { note: 'edit' })).rejects.toThrow(
    'not found'
  );
  expect(read()).toEqual(original);
});

it('rolls back earlier card writes when a later batch update fails', async () => {
  const second = { ...original, id: 'second', title: 'Second' };
  mockFiles.set('second.json', JSON.stringify(second));
  const before = new Map(mockFiles);
  mockWriteFailure = (name, text) => name === 'second.json' && text.includes('pinnedAt');

  await expect(
    updateItemsInLibrary(source, [
      { itemId: 'book', updates: { pinnedAt: '2026-02-01T12:00:00.000Z' } },
      { itemId: 'second', updates: { pinnedAt: '2026-02-01T12:00:00.001Z' } },
    ])
  ).rejects.toThrow('Could not save all card updates');

  expect(mockFiles).toEqual(before);
});

it('drops play logs on edit but keeps the notes that were linked to them', async () => {
  mockFiles.set(
    'game.json',
    JSON.stringify({
      ...original,
      id: 'game',
      type: 'game',
      cover: 'cover.jpg',
      playLogs: [
        { id: 'first', date: '2026-02-01', createdAt: original.createdAt, noteId: 'note' },
      ],
    })
  );
  mockFiles.set(
    'note.json',
    JSON.stringify({ ...original, id: 'note', type: 'note', text: 'Moment', linkedItemId: 'game' })
  );
  await updateItemInLibrary(source, 'game', { tags: ['rpg'] });
  expect(JSON.parse(mockFiles.get('game.json')!)).not.toHaveProperty('playLogs');
  expect(parseItem(JSON.parse(mockFiles.get('note.json')!))).toMatchObject({
    type: 'note',
    linkedItemId: 'game',
  });
});
