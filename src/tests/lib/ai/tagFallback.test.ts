import { loadTagAISettings } from '@/lib/ai/tagSettings';
import { generateAutoTagsAsync } from '@/lib/tags/autoTags';
import { generateExternalTags } from '@/lib/ai/externalTags';
import { localLlamaEngine } from '@/lib/ai/localLlamaEngine';

jest.mock('@/lib/ai/tagSettings', () => ({ loadTagAISettings: jest.fn() }));
jest.mock('@/lib/ai/externalTags', () => ({ generateExternalTags: jest.fn() }));
jest.mock('@/lib/ai/localLlamaEngine', () => ({
  localLlamaEngine: { isAvailable: jest.fn(), generateTags: jest.fn() },
}));
jest.mock('@/../modules/locus-library-access/src/LocusLibraryAccessModule', () => ({
  __esModule: true,
  default: {},
}));
beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(loadTagAISettings)
    .mockResolvedValue({ mode: 'local', provider: 'openai', model: '' });
});
it('uses external results and excludes tags already on the card', async () => {
  jest.mocked(generateExternalTags).mockResolvedValue(['plants', 'gardening']);
  expect(await generateAutoTagsAsync({ currentTags: ['plants'] })).toEqual(['gardening']);
  expect(localLlamaEngine.generateTags).not.toHaveBeenCalled();
});
it('falls back to the downloaded model, then heuristics', async () => {
  jest.mocked(generateExternalTags).mockResolvedValue(null);
  jest.mocked(localLlamaEngine.isAvailable).mockReturnValue(true);
  jest
    .mocked(localLlamaEngine.generateTags)
    .mockResolvedValueOnce(['gardening'])
    .mockResolvedValueOnce(null);
  expect(await generateAutoTagsAsync({ title: 'Plants' })).toEqual(['gardening']);
  expect(await generateAutoTagsAsync({ type: 'book' })).toEqual(
    expect.arrayContaining(['book', 'reading'])
  );
});
it('returns no suggestions or remote calls for cancelled or zero-limit input', async () => {
  const controller = new AbortController();
  controller.abort();
  expect(await generateAutoTagsAsync({ signal: controller.signal })).toEqual([]);
  expect(await generateAutoTagsAsync({ maxSuggestions: 0 })).toEqual([]);
  expect(generateExternalTags).not.toHaveBeenCalled();
});

it('uses only rules when AI is off even with a downloaded model', async () => {
  jest.mocked(loadTagAISettings).mockResolvedValue({ mode: 'off', provider: 'openai', model: '' });
  jest.mocked(localLlamaEngine.isAvailable).mockReturnValue(true);
  expect(await generateAutoTagsAsync({ type: 'book' })).toEqual(
    expect.arrayContaining(['book', 'reading'])
  );
  expect(generateExternalTags).not.toHaveBeenCalled();
  expect(localLlamaEngine.isAvailable).not.toHaveBeenCalled();
  expect(localLlamaEngine.generateTags).not.toHaveBeenCalled();
});

it('does not replace review tags with heuristic suggestions when the model is unavailable', async () => {
  jest.mocked(generateExternalTags).mockResolvedValue(null);
  jest.mocked(localLlamaEngine.isAvailable).mockReturnValue(false);
  const onStatus = jest.fn();
  expect(await generateAutoTagsAsync({ type: 'book', requireAI: true, onStatus })).toEqual([]);
  expect(onStatus).toHaveBeenLastCalledWith('local-model');
});
it('does not switch providers or fall back locally after a failed explicit review', async () => {
  jest.mocked(generateExternalTags).mockImplementation(async (input) => {
    input.onStatus?.('credentials');
    return null;
  });
  expect(await generateAutoTagsAsync({ type: 'book', requireAI: true })).toEqual([]);
  expect(localLlamaEngine.generateTags).not.toHaveBeenCalled();
});
