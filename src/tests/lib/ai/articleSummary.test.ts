import { Buffer } from 'buffer';
import {
  getSummaryBackend,
  requestArticleSummary,
  splitExternalSummaryText,
  summarizeArticle,
  type SummaryBackend,
} from '@/lib/ai/articleSummary';
import { splitSummaryTextByTokens } from '@/lib/ai/summaryTextChunks';
import { localLlamaEngine } from '@/lib/ai/localLlamaEngine';
import { loadTagAISettings, readTagAIKey, subscribeTagAISettings } from '@/lib/ai/tagSettings';
import { requestProviderJSON } from '@/lib/ai/tagProviders';

jest.mock('@/lib/ai/localLlamaEngine', () => ({
  localLlamaEngine: {
    isAvailable: jest.fn(),
    generateSummary: jest.fn(),
    splitSummaryText: jest.fn(),
  },
}));
jest.mock('@/lib/ai/tagSettings', () => ({
  loadTagAISettings: jest.fn(),
  readTagAIKey: jest.fn(),
  getTagAIRevision: () => 0,
  subscribeTagAISettings: jest.fn(() => () => {}),
}));
jest.mock('@/lib/ai/tagProviders', () => ({ requestProviderJSON: jest.fn() }));
const points = ['First fact', 'Second fact', 'Third fact'];
const settingsChanged = jest.mocked(subscribeTagAISettings).mock.calls[0][0];
const backend = (): SummaryBackend => ({
  split: jest.fn(async (text) => [text]),
  request: jest.fn(async () => ({ points })),
});
beforeEach(() => jest.clearAllMocks());

it('cancels an in-flight summary when AI settings change', async () => {
  let finish!: (value: unknown) => void;
  const engine = backend();
  jest.mocked(engine.request).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const pending = requestArticleSummary(
    'settings/article',
    'Text',
    'en',
    engine,
    new AbortController().signal
  );
  const failure = expect(pending).rejects.toThrow('Cancelled');
  await Promise.resolve();
  const signal = jest.mocked(engine.request).mock.calls[0][1];
  settingsChanged();
  expect(signal.aborted).toBe(true);
  finish({ points });
  await failure;
});

it('keeps inference for different libraries separate', async () => {
  const engine = backend();
  await Promise.all([
    requestArticleSummary(
      'library-one/article',
      'Text',
      'en',
      engine,
      new AbortController().signal
    ),
    requestArticleSummary(
      'library-two/article',
      'Text',
      'en',
      engine,
      new AbortController().signal
    ),
  ]);
  expect(engine.request).toHaveBeenCalledTimes(2);
});

it('preserves all Unicode content when splitting by byte or token budgets', async () => {
  const text = 'Artigo 😀 日本語\n'.repeat(2000);
  const chunks = splitExternalSummaryText(text);
  expect(chunks.length).toBeGreaterThan(1);
  expect(chunks.join('')).toBe(text);
  for (const chunk of chunks) expect(Buffer.byteLength(chunk, 'utf8')).toBeLessThanOrEqual(12000);
  const tokenChunks = await splitSummaryTextByTokens(
    text,
    async (value) => Array.from(value).length,
    40
  );
  expect(tokenChunks.join('')).toBe(text);
  expect(tokenChunks.every((chunk) => Array.from(chunk).length <= 40)).toBe(true);
});

it('processes every chunk sequentially and consolidates their summaries in the selected language', async () => {
  const engine = backend();
  jest.mocked(engine.split).mockResolvedValueOnce(['Beginning', 'Middle', 'End']);
  const result = await summarizeArticle('Full article', 'pt', engine, new AbortController().signal);
  expect(engine.request).toHaveBeenCalledTimes(4);
  expect(jest.mocked(engine.request).mock.calls.map(([prompt]) => prompt)).toEqual([
    expect.stringContaining('Beginning'),
    expect.stringContaining('Middle'),
    expect.stringContaining('End'),
    expect.stringContaining('First fact'),
  ]);
  expect(jest.mocked(engine.request).mock.calls[3][0]).toContain('Brazilian Portuguese');
  expect(result).toMatchObject({ points, language: 'pt' });
});

it('rejects missing content, invalid responses and cancellation', async () => {
  const engine = backend();
  await expect(summarizeArticle('', 'en', engine, new AbortController().signal)).rejects.toThrow();
  jest.mocked(engine.request).mockResolvedValueOnce({ points: ['only one'] });
  await expect(
    summarizeArticle('Article', 'en', engine, new AbortController().signal)
  ).rejects.toThrow('Invalid summary');
  const controller = new AbortController();
  controller.abort();
  await expect(summarizeArticle('Article', 'en', engine, controller.signal)).rejects.toThrow();
  // The native AbortSignal polyfill has no throwIfAborted method.
  await expect(
    summarizeArticle('Article', 'en', engine, { aborted: true } as AbortSignal)
  ).rejects.toThrow('Cancelled');
});

it('requires the selected backend to be configured and never falls back to another mode', async () => {
  jest.mocked(loadTagAISettings).mockResolvedValue({ mode: 'off', provider: 'openai', model: '' });
  expect(await getSummaryBackend()).toBeNull();
  jest
    .mocked(loadTagAISettings)
    .mockResolvedValue({ mode: 'local', provider: 'openai', model: '' });
  jest.mocked(localLlamaEngine.isAvailable).mockReturnValue(false);
  expect(await getSummaryBackend()).toBeNull();
  jest.mocked(localLlamaEngine.isAvailable).mockReturnValue(true);
  expect(await getSummaryBackend()).not.toBeNull();
  jest
    .mocked(loadTagAISettings)
    .mockResolvedValue({ mode: 'external', provider: 'openai', model: 'test-model' });
  jest.mocked(readTagAIKey).mockResolvedValue(null);
  expect(await getSummaryBackend()).toBeNull();
  jest.mocked(readTagAIKey).mockResolvedValue('test-only-key');
  const external = await getSummaryBackend();
  jest.mocked(requestProviderJSON).mockRejectedValue(new Error('Network unavailable'));
  await expect(external!.request('Article', new AbortController().signal)).rejects.toThrow(
    'Network unavailable'
  );
  expect(localLlamaEngine.generateSummary).not.toHaveBeenCalled();
});

it('shares inference per library and article while cancelling consumers independently', async () => {
  let complete!: (value: unknown) => void;
  const engine = backend();
  jest.mocked(engine.request).mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    })
  );
  const first = new AbortController();
  const one = requestArticleSummary('library/article', 'Text', 'en', engine, first.signal);
  const two = requestArticleSummary(
    'library/article',
    'Text',
    'en',
    engine,
    new AbortController().signal
  );
  const failure = expect(one).rejects.toThrow('Cancelled');
  first.abort();
  await Promise.resolve();
  complete({ points });
  await failure;
  expect(await two).toMatchObject({ points });
  expect(engine.request).toHaveBeenCalledTimes(1);
  expect(jest.mocked(engine.request).mock.calls[0][1].aborted).toBe(true); // released after last consumer
});
