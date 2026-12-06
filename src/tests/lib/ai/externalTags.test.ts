import { Platform } from 'react-native';
import { generateExternalTags, cleanExternalTags } from '@/lib/ai/externalTags';
import { loadTagAISettings, readTagAIKey, subscribeTagAISettings } from '@/lib/ai/tagSettings';
import { requestProviderTags, TagProviderError } from '@/lib/ai/tagProviders';
import { prepareTagImages } from '@/lib/ai/tagImages';

let mockRevision = 0;
jest.mock('@/lib/ai/tagSettings', () => ({
  loadTagAISettings: jest.fn(),
  readTagAIKey: jest.fn(),
  getTagAIRevision: () => mockRevision,
  subscribeTagAISettings: jest.fn(() => () => {}),
}));
jest.mock('@/lib/ai/tagProviders', () => ({
  ...jest.requireActual('@/lib/ai/tagProviders'),
  requestProviderTags: jest.fn(),
}));
jest.mock('@/lib/ai/tagImages', () => ({ prepareTagImages: jest.fn() }));
jest.mock('@/../modules/locus-library-access/src/LocusLibraryAccessModule', () => ({
  __esModule: true,
  default: {},
}));

beforeEach(() => {
  jest.useFakeTimers();
  mockRevision += 1;
  jest.mocked(subscribeTagAISettings).mock.calls.forEach(([listener]) => listener());
  jest.mocked(requestProviderTags).mockReset();
  jest.mocked(prepareTagImages).mockReset();
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
  jest.mocked(loadTagAISettings).mockResolvedValue({
    mode: 'external',
    provider: 'openai',
    model: 'test-vision',
    credentialId: 'test-credential-id',
  });
  jest.mocked(readTagAIKey).mockResolvedValue('test-only-credential');
  jest.mocked(prepareTagImages).mockResolvedValue([]);
  jest.mocked(requestProviderTags).mockResolvedValue({ tags: ['gardening'] });
});
afterEach(() => jest.useRealTimers());

it('waits 1.2 seconds, deduplicates concurrent calls and reuses cached results', async () => {
  const first = generateExternalTags({ title: 'Plants' });
  const second = generateExternalTags({ title: 'Plants' });
  await jest.advanceTimersByTimeAsync(1199);
  expect(requestProviderTags).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(await first).toEqual(['gardening']);
  expect(await second).toEqual(['gardening']);
  expect(await generateExternalTags({ title: 'Plants' })).toEqual(['gardening']);
  expect(requestProviderTags).toHaveBeenCalledTimes(1);
});
it('does not send obsolete input cancelled during debounce', async () => {
  const controller = new AbortController();
  const pending = generateExternalTags({ title: 'Old', signal: controller.signal }).catch(() => []);
  await jest.advanceTimersByTimeAsync(600);
  controller.abort();
  await jest.advanceTimersByTimeAsync(1200);
  expect(await pending).toEqual([]);
  expect(requestProviderTags).not.toHaveBeenCalled();
});
it('keeps a shared call alive when only one consumer cancels', async () => {
  const controller = new AbortController();
  const first = generateExternalTags({ title: 'Shared', signal: controller.signal });
  const second = generateExternalTags({ title: 'Shared' });
  await jest.advanceTimersByTimeAsync(600);
  controller.abort();
  await jest.advanceTimersByTimeAsync(600);
  expect(await first).toEqual([]);
  expect(await second).toEqual(['gardening']);
  expect(requestProviderTags).toHaveBeenCalledTimes(1);
});
it('analyzes image-only input and limits a selection to ten images', async () => {
  const images = Array.from({ length: 11 }, (_, index) => ({ uri: `file:///image-${index}.jpg` }));
  const pending = generateExternalTags({ type: 'image', images });
  await jest.advanceTimersByTimeAsync(1200);
  await pending;
  expect(prepareTagImages).toHaveBeenCalledWith(images.slice(0, 10), expect.any(AbortSignal));
});
it('records errors without repeating a failed input', async () => {
  jest.mocked(requestProviderTags).mockRejectedValue(new TagProviderError('credentials'));
  const onStatus = jest.fn();
  const pending = generateExternalTags({ title: 'Plants', onStatus });
  await jest.advanceTimersByTimeAsync(1200);
  expect(await pending).toBeNull();
  expect(onStatus).toHaveBeenLastCalledWith('credentials');
  expect(await generateExternalTags({ title: 'Plants', onStatus })).toBeNull();
  expect(requestProviderTags).toHaveBeenCalledTimes(1);
});
it('enforces the deadline even if a native operation never finishes', async () => {
  jest.mocked(prepareTagImages).mockReturnValue(new Promise(() => {}));
  const onFailure = jest.fn();
  const pending = generateExternalTags({ title: 'Plants', onFailure });
  await jest.advanceTimersByTimeAsync(31_200);
  expect(await pending).toBeNull();
  expect(onFailure).toHaveBeenLastCalledWith({ code: 'timeout' });
  expect(requestProviderTags).not.toHaveBeenCalled();
});
it('never sends to a provider in local mode or on web', async () => {
  jest
    .mocked(loadTagAISettings)
    .mockResolvedValue({ mode: 'local', provider: 'openai', model: '' });
  expect(await generateExternalTags({ title: 'Local' })).toBeNull();
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
  expect(await generateExternalTags({ title: 'Web' })).toBeNull();
  expect(requestProviderTags).not.toHaveBeenCalled();
});
it('does not send embedded note image bytes or image references', async () => {
  const pending = generateExternalTags({
    type: 'note',
    text: 'Plants ![leaf](data:image/png;base64,dGVzdA==) <img src="file:///private.jpg">',
  });
  await jest.advanceTimersByTimeAsync(1200);
  await pending;
  const sent = jest.mocked(requestProviderTags).mock.calls[0][0];
  expect(sent.images).toEqual([]);
  expect(sent.prompt).toContain('Plants');
  expect(sent.prompt).not.toContain('dGVzdA==');
  expect(sent.prompt).not.toContain('file:///private.jpg');
});
it('normalizes tags, matches existing tags and rejects invalid output', () => {
  expect(
    cleanExternalTags(
      { tags: ['##React Native', 'react native', null, 'x', 'gardening'] },
      { existingTags: ['React Native'], maxSuggestions: 1 }
    )
  ).toEqual(['React Native']);
  expect(() => cleanExternalTags({ tags: 'invalid' }, {})).toThrow();
  expect(() => cleanExternalTags({ tags: [null, 'x'] }, {})).toThrow();
});

it('requests a fresh result for an explicit review instead of using the automatic cache', async () => {
  const first = generateExternalTags({ title: 'Plants' });
  await jest.advanceTimersByTimeAsync(1200);
  await first;
  const review = generateExternalTags({ title: 'Plants', requireAI: true });
  await jest.advanceTimersByTimeAsync(1200);
  await review;
  expect(requestProviderTags).toHaveBeenCalledTimes(2);
});
