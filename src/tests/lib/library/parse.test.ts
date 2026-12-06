import { parseItem } from '@/lib/library/parse';

const base = { id: 'item-1', createdAt: '2026-01-02T03:04:05.000Z' };

describe('parseItem', () => {
  it('rejects values that are not objects and invalid common fields', () => {
    expect(() => parseItem(null)).toThrow('not a JSON object');
    expect(() => parseItem([])).toThrow('not a JSON object');
    expect(() => parseItem({ ...base, id: '' })).toThrow('missing "id"');
    expect(() => parseItem({ ...base, type: 'unknown' })).toThrow('unknown "type"');
    expect(() => parseItem({ ...base, type: 'note', createdAt: 4 })).toThrow('missing "createdAt"');
  });

  it('validates required fields for every supported item type', () => {
    const required: Record<string, Record<string, unknown>> = {
      note: { text: 'text' },
      quote: { text: 'text' },
      image: { image: 'image.jpg' },
      pdf: { pdf: 'file.pdf' },
      video: { video: 'videos/clip.mp4' },
      audio: { audio: 'audios/recording.m4a' },
      link: { url: 'url', siteTitle: 'siteTitle', favicon: 'favicon' },
      article: { url: 'url', title: 'title', thumbnail: 'thumbnail' },
      tiktok: { url: 'url', title: 'title', thumbnail: 'thumbnail' },
      youtube: { url: 'url', title: 'title', thumbnail: 'thumbnail' },
      tweet: { author: 'author', avatar: 'avatar', text: 'text' },
      reddit: { subreddit: 'subreddit', subredditAvatar: 'subredditAvatar', title: 'title' },
      book: { isbn: 'isbn', title: 'title' },
      music: { title: 'title', artist: 'artist', cover: 'cover' },
      movie: { title: 'title', poster: 'poster' },
      tvshow: { title: 'title', poster: 'poster', tmdbId: 5, seasons: [] },
      game: { title: 'title', cover: 'cover' },
    };

    for (const [type, fields] of Object.entries(required)) {
      expect(() => parseItem({ ...base, type })).toThrow(`"${type}" item is missing`);
      expect(parseItem({ ...base, type, ...fields, relatedItemIds: ['other'] })).toMatchObject({
        relatedItemIds: ['other'],
        version: 1,
        updatedAt: base.createdAt,
      });
    }
  });

  it('preserves grouped image references and keeps legacy single-image cards valid', () => {
    const legacy = parseItem({ ...base, type: 'image', image: 'images/one.jpg' });
    expect(legacy).toMatchObject({ image: 'images/one.jpg' });
    expect(legacy).not.toHaveProperty('images');

    expect(
      parseItem({
        ...base,
        type: 'image',
        image: 'images/one.jpg',
        images: ['images/one.jpg', 'images/two.png'],
      })
    ).toMatchObject({ images: ['images/one.jpg', 'images/two.png'] });
  });

  it('filters invalid grouped image references and caps the list at ten', () => {
    const parsed = parseItem({
      ...base,
      type: 'image',
      image: 'images/one.jpg',
      images: [null, ...Array.from({ length: 12 }, (_, index) => `images/${index}.jpg`)],
    });
    expect(parsed.type === 'image' ? parsed.images : undefined).toHaveLength(10);
    expect(parsed.type === 'image' ? parsed.images?.[0] : undefined).toBe('images/0.jpg');
  });

  it('decodes text fields, drops invalid linked ids, and keeps valid links', () => {
    expect(
      parseItem({
        ...base,
        type: 'note',
        text: 'Tea &amp; toast',
        title: 'A &lt; B',
        linkedItemId: '',
      })
    ).toMatchObject({ text: 'Tea & toast', title: 'A < B' });
    expect(
      parseItem({ ...base, type: 'note', text: 'linked', linkedItemId: 'book-1' })
    ).toMatchObject({ linkedItemId: 'book-1' });
  });

  it('keeps valid pinned timestamps and discards invalid values', () => {
    const note = {
      ...base,
      type: 'note',
      text: 'Pinned note',
      pinnedAt: '2026-02-03T04:05:06.000Z',
    };
    expect(parseItem(note)).toMatchObject({ pinnedAt: note.pinnedAt });
    expect(parseItem({ ...note, pinnedAt: 'not-a-date' })).not.toHaveProperty('pinnedAt');
    expect(parseItem({ ...note, pinnedAt: 42 })).not.toHaveProperty('pinnedAt');
  });

  it('preserves valid archive timestamps and removes malformed ones', () => {
    const note = {
      ...base,
      type: 'note',
      text: 'Archived',
      archivedAt: '2026-02-03T04:05:06.000Z',
    };
    expect(parseItem(note)).toMatchObject({ archivedAt: note.archivedAt });
    expect(parseItem({ ...note, archivedAt: 'not-a-date' })).not.toHaveProperty('archivedAt');
    expect(parseItem({ ...note, archivedAt: 42 })).not.toHaveProperty('archivedAt');
  });

  it.each([
    ['tiktok', { url: 'u', title: 't', thumbnail: 'th' }],
    ['article', { url: 'u', title: 't', thumbnail: 'th' }],
    ['youtube', { url: 'u', title: 't', thumbnail: 'th' }],
    ['book', { isbn: '1', title: 't' }],
    ['movie', { title: 't', poster: 'p' }],
    ['game', { title: 't', cover: 'c' }],
    ['tvshow', { title: 't', poster: 'p', tmdbId: 5, seasons: [] }],
  ])('strips legacy tracking fields from %s cards', (type, fields) => {
    const item = parseItem({
      ...base,
      type,
      ...fields,
      progressStatus: 'completed',
      completedAt: '2026-01-03T00:00:00.000Z',
      review: { rating: 5, comments: 'Great' },
      readingLogs: [{ id: 'a', date: '2026-01-02', page: 3, createdAt: base.createdAt }],
      playLogs: [{ id: 'b', date: '2026-01-02', createdAt: base.createdAt }],
      tags: ['keep'],
    });
    for (const key of ['progressStatus', 'completedAt', 'review', 'readingLogs', 'playLogs']) {
      expect(item).not.toHaveProperty(key);
    }
    expect(item.tags).toEqual(['keep']);
  });

  it('validates persisted audio waveform samples', () => {
    const audio = parseItem({
      ...base,
      type: 'audio',
      audio: 'audios/recording.m4a',
      waveform: [2, 50, 130, 'invalid'],
    });
    expect(audio).toMatchObject({ waveform: [8, 50, 100] });

    const invalid = parseItem({
      ...base,
      type: 'audio',
      audio: 'audios/recording.m4a',
      waveform: 'bad data',
    });
    expect(invalid).not.toHaveProperty('waveform');
  });

  it('keeps valid audio transcripts and discards malformed transcript values', () => {
    const audio = parseItem({
      ...base,
      type: 'audio',
      audio: 'audios/recording.m4a',
      transcript: 'Olá &amp; bem-vindo.',
    });
    expect(audio).toMatchObject({ transcript: 'Olá & bem-vindo.' });

    const invalid = parseItem({
      ...base,
      type: 'audio',
      audio: 'audios/recording.m4a',
      transcript: ['not', 'text'],
    });
    expect(invalid).not.toHaveProperty('transcript');
  });

  it('keeps TV show seasons as information only', () => {
    const show = parseItem({
      ...base,
      type: 'tvshow',
      title: 'A &amp; B',
      poster: 'poster.jpg',
      tmdbId: 5,
      seasons: [
        {
          seasonNumber: 1,
          name: 'Season &amp; One',
          episodeCount: 8,
          progressStatus: 'completed',
          completedAt: '2026-01-03T00:00:00.000Z',
          review: { rating: 4.5, comments: 'Loved &amp; it' },
        },
        { seasonNumber: 2, name: 'Season Two', overview: 'A &amp; B' },
        { seasonNumber: 'bad', name: 'Malformed' },
      ],
    });
    expect(show).toMatchObject({
      type: 'tvshow',
      title: 'A & B',
      seasons: [
        { seasonNumber: 1, name: 'Season & One', episodeCount: 8 },
        { seasonNumber: 2, name: 'Season Two', overview: 'A & B' },
      ],
    });
    if (show.type !== 'tvshow') throw new Error('expected tvshow');
    expect(show.seasons).toHaveLength(2);
    for (const key of ['progressStatus', 'completedAt', 'review']) {
      expect(show.seasons[0]).not.toHaveProperty(key);
    }
  });

  it('normalizes quote and book authors', () => {
    const quote = parseItem({ ...base, type: 'quote', text: 'Words', author: 'A &amp; B' });
    expect(quote).toMatchObject({ author: 'A & B' });

    const book = parseItem({
      ...base,
      type: 'book',
      isbn: '1234567890',
      title: 'Book',
      authors: ['A &amp; B', 3],
    });
    expect(book).toMatchObject({
      authors: ['A & B', '3'],
    });
  });
});

describe('related card parsing', () => {
  it.each([undefined, null, 'bad', 42, {}, []])(
    'ignores invalid/absent lists: %p',
    (relatedItemIds) => {
      expect(
        parseItem({ ...base, type: 'note', text: 'body', relatedItemIds }).relatedItemIds
      ).toBeUndefined();
    }
  );
  it('drops invalid IDs, duplicates and self references while preserving missing-card IDs', () => {
    expect(
      parseItem({
        ...base,
        type: 'note',
        text: 'body',
        relatedItemIds: ['', '  ', null, 2, 'item-1', 'other', 'other', 'missing'],
      }).relatedItemIds
    ).toEqual(['other', 'missing']);
  });
  it('keeps valid article highlights and drops invalid ones', () => {
    const article = { ...base, type: 'article', url: 'u', title: 't', thumbnail: 'th' };
    const valid = {
      id: 'h1',
      color: 'pink',
      start: 0,
      end: 4,
      text: 'Text',
      createdAt: base.createdAt,
    };
    expect(
      parseItem({ ...article, readingHighlights: [valid, { ...valid, id: 'h2', color: 'gold' }] })
    ).toMatchObject({ readingHighlights: [valid] });
    expect(parseItem({ ...article, readingHighlights: 'x' })).not.toHaveProperty(
      'readingHighlights'
    );
    expect(parseItem({ ...article, readingHighlights: [] })).not.toHaveProperty(
      'readingHighlights'
    );
  });
});
