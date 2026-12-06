import { localLlamaEngine } from '@/lib/ai/localLlamaEngine';
import { loadTagAISettings } from '@/lib/ai/tagSettings';

jest.mock('llama.rn', () => ({}));
jest.mock('@/lib/ai/localModelManager', () => ({}));
jest.mock('@/lib/ai/tagSettings', () => ({ loadTagAISettings: jest.fn() }));
jest.mock('@/lib/tags/autoTags', () => ({
  normalizeTag: (tag: string) => tag.toLowerCase(),
  matchExistingTag: () => null,
}));
afterEach(() => jest.restoreAllMocks());

it('serializes article summaries and tags on the same native context', async () => {
  let finish!: (value: { text: string }) => void;
  let started!: () => void;
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const context = {
    tokenize: jest.fn(async () => ({ tokens: [1, 2, 3] })),
    completion: jest
      .fn()
      .mockImplementationOnce(() => {
        started();
        return new Promise((resolve) => {
          finish = resolve;
        });
      })
      .mockResolvedValueOnce({ text: '{"tags":["plants"]}' }),
    stopCompletion: jest.fn(async () => {}),
  };
  jest.spyOn(localLlamaEngine, 'getContext').mockResolvedValue(context as never);
  jest
    .mocked(loadTagAISettings)
    .mockResolvedValue({ mode: 'local', provider: 'openai', model: '' });
  const summary = localLlamaEngine.generateSummary(
    'Summarize article',
    new AbortController().signal
  );
  await ready;
  const tags = localLlamaEngine.generateTags({ title: 'Plants' });
  expect(context.completion).toHaveBeenCalledTimes(1);
  finish({ text: '{"points":["First","Second","Third"]}' });
  expect(await summary).toEqual({ points: ['First', 'Second', 'Third'] });
  expect(await tags).toEqual(['plants']);
  expect(context.completion).toHaveBeenCalledTimes(2);
});
it('does not start inference if AI was disabled while the model was loading', async () => {
  let finish!: (context: never) => void;
  const context = { completion: jest.fn() };
  jest.spyOn(localLlamaEngine, 'getContext').mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const pending = localLlamaEngine.generateTags({ title: 'Plants' });
  jest.mocked(loadTagAISettings).mockResolvedValue({ mode: 'off', provider: 'openai', model: '' });
  finish(context as never);
  expect(await pending).toBeNull();
  expect(context.completion).not.toHaveBeenCalled();
});
it('does not initialize a cancelled request', async () => {
  const getContext = jest.spyOn(localLlamaEngine, 'getContext');
  const controller = new AbortController();
  controller.abort();
  expect(await localLlamaEngine.generateTags({ signal: controller.signal })).toBeNull();
  expect(getContext).not.toHaveBeenCalled();
});
it('stops native completion and discards its result when cancelled', async () => {
  let finish!: (value: { text: string }) => void;
  const completion = new Promise<{ text: string }>((resolve) => {
    finish = resolve;
  });
  let started!: () => void;
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  const context = {
    completion: jest.fn(() => {
      started();
      return completion;
    }),
    stopCompletion: jest.fn(async () => {
      finish({ text: '{"tags":["plants"]}' });
    }),
  };
  jest.spyOn(localLlamaEngine, 'getContext').mockResolvedValue(context as never);
  jest
    .mocked(loadTagAISettings)
    .mockResolvedValue({ mode: 'local', provider: 'openai', model: '' });
  const controller = new AbortController();
  const pending = localLlamaEngine.generateTags({ title: 'Plants', signal: controller.signal });
  await ready;
  controller.abort();
  expect(await pending).toBeNull();
  expect(context.stopCompletion).toHaveBeenCalledTimes(1);
});
