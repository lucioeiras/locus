import { cardTagInput, reviewedTags, reviewCards } from '@/lib/ai/reviewCards';
import { generateAutoTagsAsync } from '@/lib/tags/autoTags';
import type { LibraryItem } from '@/lib/library/types';

jest.mock('@/lib/tags/autoTags', () => ({
  generateAutoTagsAsync: jest.fn(),
  normalizeTag: (tag: string) => tag.toLowerCase().replace(/\s+/g, '-'),
}));
const card = (id = 'card-1', overrides: Partial<LibraryItem> = {}): LibraryItem =>
  ({
    id,
    version: 1,
    type: 'note',
    text: 'Saved content',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    tags: ['manual', 'old-auto'],
    autoTags: ['old-auto'],
    ...overrides,
  }) as LibraryItem;

describe('external review rate limits', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  it('retries only the limited card, then continues without repeating successful cards', async () => {
    const test = setup([
      card('first', { text: 'First' }),
      card('second', { text: 'Second' }),
      card('third', { text: 'Third' }),
    ]);
    jest
      .mocked(generateAutoTagsAsync)
      .mockResolvedValueOnce(['new-auto'])
      .mockImplementationOnce(async (input) => {
        input.onFailure?.({ code: 'limit', retryAfterMs: 65000, retryable: true });
        return [];
      });
    const onWait = jest.fn();
    const pending = reviewCards({ ...test.options, provider: 'gemini', onWait });
    await jest.runAllTimersAsync();
    expect(await pending).toMatchObject({
      updated: 3,
      failed: 0,
      failedItemIds: [],
      remainingItemIds: [],
    });
    expect(jest.mocked(generateAutoTagsAsync).mock.calls.map(([input]) => input.text)).toEqual([
      'First',
      'Second',
      'Second',
      'Third',
    ]);
    expect(test.update).toHaveBeenCalledTimes(3);
    expect(onWait).toHaveBeenCalledWith({ reason: 'rate-limit', seconds: 65 });
  });
  it('leaves the current card pending when cancellation interrupts a retry wait', async () => {
    const test = setup([card('first'), card('next')]);
    jest.mocked(generateAutoTagsAsync).mockImplementation(async (input) => {
      input.onFailure?.({ code: 'limit' });
      return [];
    });
    const result = await reviewCards({
      ...test.options,
      provider: 'gemini',
      onWait: (wait) => {
        if (wait?.reason === 'rate-limit') test.controller.abort();
      },
    });
    expect(result).toMatchObject({
      cancelled: true,
      completed: 0,
      failed: 0,
      remainingItemIds: ['first', 'next'],
    });
    expect(test.update).not.toHaveBeenCalled();
    expect(generateAutoTagsAsync).toHaveBeenCalledTimes(1);
  });
  it('stops after three retries and retains the untouched queue', async () => {
    const test = setup([card('limited'), card('pending')]);
    jest.mocked(generateAutoTagsAsync).mockImplementation(async (input) => {
      input.onFailure?.({ code: 'limit' });
      return [];
    });
    const pending = reviewCards({ ...test.options, provider: 'gemini' });
    await jest.runAllTimersAsync();
    expect(await pending).toMatchObject({
      completed: 1,
      failed: 1,
      error: 'limit',
      failedItemIds: ['limited'],
      remainingItemIds: ['pending'],
    });
    expect(generateAutoTagsAsync).toHaveBeenCalledTimes(4);
    expect(test.update).not.toHaveBeenCalled();
  });
  it('does not retry a daily quota', async () => {
    const test = setup();
    jest.mocked(generateAutoTagsAsync).mockImplementation(async (input) => {
      input.onFailure?.({ code: 'limit', retryable: false });
      return [];
    });
    expect(await reviewCards({ ...test.options, provider: 'gemini' })).toMatchObject({
      failed: 1,
      error: 'limit',
    });
    expect(generateAutoTagsAsync).toHaveBeenCalledTimes(1);
  });
  it('skips a card edited during the pause without sending its old content again', async () => {
    const test = setup([card('edited')]);
    jest.mocked(generateAutoTagsAsync).mockImplementation(async (input) => {
      input.onFailure?.({ code: 'limit' });
      return [];
    });
    const pending = reviewCards({
      ...test.options,
      provider: 'gemini',
      onWait: (wait) => {
        if (wait?.reason === 'rate-limit')
          test.current.set('edited', card('edited', { text: 'New content' }));
      },
    });
    await jest.runAllTimersAsync();
    expect(await pending).toMatchObject({ skipped: 1, failed: 0, updated: 0 });
    expect(generateAutoTagsAsync).toHaveBeenCalledTimes(1);
    expect(test.update).not.toHaveBeenCalled();
  });
});
function setup(items = [card()]) {
  const current = new Map(items.map((item) => [item.id, item]));
  const controller = new AbortController();
  const update = jest.fn(
    async (item: LibraryItem, updates: { tags: string[]; autoTags: string[] }) => {
      current.set(item.id, { ...item, ...updates } as LibraryItem);
    }
  );
  return {
    items,
    current,
    controller,
    update,
    options: {
      items,
      existingTags: ['manual', 'new-auto'],
      analyzeImages: true,
      signal: controller.signal,
      getCurrentItem: (id: string) => current.get(id),
      update,
      onProgress: jest.fn(),
    },
  };
}
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(generateAutoTagsAsync).mockResolvedValue(['new-auto']);
});
it('replaces only automatic tags and deduplicates suggestions against manual tags', () => {
  expect(reviewedTags(card(), ['manual', 'new-auto', 'New Auto'])).toEqual({
    tags: ['manual', 'new-auto'],
    autoTags: ['new-auto'],
  });
  expect(reviewedTags(card(), ['manual'])).toEqual({ tags: ['manual'], autoTags: [] });
});
it('reviews every card including archived ones and persists only tag fields', async () => {
  const test = setup([card(), card('archived', { archivedAt: '2026-01-02' })]);
  expect(await reviewCards(test.options)).toMatchObject({
    total: 2,
    completed: 2,
    updated: 2,
    failed: 0,
  });
  expect(test.update).toHaveBeenNthCalledWith(1, test.items[0], {
    tags: ['manual', 'new-auto'],
    autoTags: ['new-auto'],
  });
  expect(generateAutoTagsAsync).toHaveBeenCalledWith(
    expect.objectContaining({ requireAI: true, signal: test.controller.signal })
  );
});
it('uses saved image assets but does not send covers, PDFs or audio files', () => {
  const image = card('image', {
    type: 'image',
    image: 'file:///one.jpg',
    images: ['file:///one.jpg', 'file:///two.jpg'],
  });
  expect(cardTagInput(image, []).images).toEqual([
    { uri: 'file:///one.jpg' },
    { uri: 'file:///two.jpg' },
  ]);
  const book = card('book', {
    type: 'book',
    title: 'A book',
    authors: ['Author'],
    description: 'Book text',
    cover: 'file:///cover.jpg',
  });
  expect(cardTagInput(book, [])).toMatchObject({
    title: 'A book',
    author: 'Author',
    text: 'Book text',
  });
  expect(cardTagInput(book, []).images).toBeUndefined();
  expect(
    JSON.stringify(
      cardTagInput(
        card('audio', { type: 'audio', audio: 'file:///audio.m4a', transcript: 'Speech' }),
        []
      )
    )
  ).not.toContain('file:///audio');
  expect(
    JSON.stringify(cardTagInput(card('pdf', { type: 'pdf', pdf: 'file:///document.pdf' }), []))
  ).not.toContain('document.pdf');
});
it('skips local image-only cards without changing their tags', async () => {
  const image = {
    id: 'image',
    version: 1,
    type: 'image',
    image: 'file:///one.jpg',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  } as LibraryItem;
  const test = setup([image]);
  expect(await reviewCards({ ...test.options, analyzeImages: false })).toMatchObject({
    skipped: 1,
    updated: 0,
  });
  expect(generateAutoTagsAsync).not.toHaveBeenCalled();
});
it('keeps old tags and stops on provider authentication errors', async () => {
  jest.mocked(generateAutoTagsAsync).mockImplementation(async (input) => {
    input.onStatus?.('credentials');
    return [];
  });
  const test = setup([card(), card('second')]);
  expect(await reviewCards(test.options)).toMatchObject({
    completed: 1,
    failed: 1,
    updated: 0,
    error: 'credentials',
  });
  expect(generateAutoTagsAsync).toHaveBeenCalledTimes(1);
  expect(test.update).not.toHaveBeenCalled();
});
it('continues after an invalid response while preserving that card', async () => {
  jest.mocked(generateAutoTagsAsync).mockImplementationOnce(async (input) => {
    input.onStatus?.('response');
    return [];
  });
  const test = setup([card(), card('second')]);
  expect(await reviewCards(test.options)).toMatchObject({ completed: 2, failed: 1, updated: 1 });
  expect(test.current.get('card-1')?.autoTags).toEqual(['old-auto']);
});
it('discards results for cards edited while inference was in progress', async () => {
  const test = setup();
  jest.mocked(generateAutoTagsAsync).mockImplementationOnce(async () => {
    test.current.set('card-1', card('card-1', { tags: ['new-manual'], updatedAt: '2026-02-01' }));
    return ['new-auto'];
  });
  expect(await reviewCards(test.options)).toMatchObject({ skipped: 1, updated: 0 });
  expect(test.update).not.toHaveBeenCalled();
});
async function waitForRequest() {
  for (
    let tick = 0;
    tick < 20 && !jest.mocked(generateAutoTagsAsync).mock.calls.length;
    tick += 1
  ) {
    await Promise.resolve();
  }
}
it('cancels without writing a late response or starting the next card', async () => {
  let finish!: (tags: string[]) => void;
  jest.mocked(generateAutoTagsAsync).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const test = setup([card(), card('second')]);
  const pending = reviewCards(test.options);
  // The rate limiter resolves before the request starts, so wait for the first card's request.
  await waitForRequest();
  expect(generateAutoTagsAsync).toHaveBeenCalledTimes(1);
  test.controller.abort();
  finish(['late']);
  expect(await pending).toMatchObject({ cancelled: true, updated: 0 });
  expect(test.update).not.toHaveBeenCalled();
  expect(generateAutoTagsAsync).toHaveBeenCalledTimes(1);
});
it('stops after a write failure instead of continuing to consume the provider API', async () => {
  const test = setup([card(), card('second')]);
  test.update.mockRejectedValueOnce(new Error('Read-only library'));
  expect(await reviewCards(test.options)).toMatchObject({
    completed: 1,
    failed: 1,
    error: 'storage',
  });
  expect(generateAutoTagsAsync).toHaveBeenCalledTimes(1);
});

it('preserves safe diagnostic details for the failed card', async () => {
  jest.mocked(generateAutoTagsAsync).mockImplementation(async (input) => {
    input.onFailure?.({ code: 'billing', httpStatus: 429, providerCode: 'insufficient_quota' });
    input.onStatus?.('billing');
    return [];
  });
  const test = setup();
  const outcome = await reviewCards(test.options);
  expect(outcome.failures).toEqual([
    {
      itemId: 'card-1',
      title: undefined,
      position: 1,
      code: 'billing',
      httpStatus: 429,
      providerCode: 'insufficient_quota',
    },
  ]);
  expect(test.update).not.toHaveBeenCalled();
});

it('caps visible diagnostic details while retaining the full failure count', async () => {
  jest.mocked(generateAutoTagsAsync).mockImplementation(async (input) => {
    input.onStatus?.('response');
    return [];
  });
  const test = setup(Array.from({ length: 7 }, (_, index) => card(`card-${index}`)));
  const onFailure = jest.fn();
  const outcome = await reviewCards({ ...test.options, onFailure });
  expect(outcome.failed).toBe(7);
  expect(outcome.completed).toBe(7);
  expect(outcome.failures).toHaveLength(5);
  expect(outcome.failedItemIds).toEqual(test.items.map((item) => item.id));
  expect(outcome.remainingItemIds).toEqual([]);
  expect(onFailure).toHaveBeenCalledTimes(5);
});

it('keeps failed and unprocessed IDs separate after an interrupted batch', async () => {
  const test = setup([card('success'), card('failure'), card('pending')]);
  jest
    .mocked(generateAutoTagsAsync)
    .mockResolvedValueOnce(['new-auto'])
    .mockImplementationOnce(async (input) => {
      input.onStatus?.('limit');
      return [];
    });
  const outcome = await reviewCards(test.options);
  expect(outcome.updated).toBe(1);
  expect(outcome.failedItemIds).toEqual(['failure']);
  expect(outcome.remainingItemIds).toEqual(['pending']);
});
