import { act, renderHook } from '@testing-library/react-native';
import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { generateAutoTagsAsync } from '@/lib/tags/autoTags';

jest.mock('@/lib/tags/autoTags', () => ({
  generateAutoTagsAsync: jest.fn(),
  normalizeTag: (tag: string) => tag.toLowerCase().replace(/ /g, '-'),
}));
const mockListeners = new Set<() => void>();
jest.mock('@/lib/ai/tagSettings', () => ({
  subscribeTagAISettings: (listener: () => void) => {
    mockListeners.add(listener);
    return () => {
      mockListeners.delete(listener);
    };
  },
}));
beforeEach(() => {
  jest.clearAllMocks();
});

it.each(['content', 'close', 'save', 'configuration', 'unmount'])(
  'discards late results after %s changes',
  async (change) => {
    let finish!: (tags: string[]) => void;
    jest.mocked(generateAutoTagsAsync).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const hook = await renderHook<
      ReturnType<typeof useAutoTagSession>,
      { visible: boolean; saving: boolean; key: string }
    >(({ visible, saving, key }) => useAutoTagSession(visible, saving, key), {
      initialProps: { visible: true, saving: false, key: 'first' },
    });
    const pending = hook.result.current.generate({ title: 'first' });
    if (change === 'unmount') await hook.unmount();
    else if (change === 'configuration')
      await act(() => {
        mockListeners.forEach((listener) => listener());
      });
    else
      await hook.rerender({
        visible: change !== 'close',
        saving: change === 'save',
        key: change === 'content' ? 'second' : 'first',
      });
    finish(['obsolete']);
    expect(await pending).toEqual([]);
    expect(jest.mocked(generateAutoTagsAsync).mock.calls[0][0].signal?.aborted).toBe(true);
  }
);
it('preserves explicit removals across suggestions without filtering manual tags', async () => {
  jest.mocked(generateAutoTagsAsync).mockResolvedValue(['gardening', 'plants']);
  const { result, rerender } = await renderHook<
    ReturnType<typeof useAutoTagSession>,
    { key: string }
  >(({ key }) => useAutoTagSession(true, false, key), {
    initialProps: { key: 'first' },
  });
  result.current.rememberRemovedTag('gardening');
  expect(await result.current.generate({ title: 'Plants' })).toEqual(['plants']);
  await rerender({ key: 'edited' });
  expect(result.current.filterRemoved(['manual', 'gardening', 'plants'])).toEqual([
    'manual',
    'plants',
  ]);
});
it('does not start a new request on rerenders caused only by tag edits', async () => {
  jest.mocked(generateAutoTagsAsync).mockResolvedValue(['plants']);
  const { result, rerender } = await renderHook(() => useAutoTagSession(true, false, 'unchanged'));
  await result.current.generate({ title: 'Plants' });
  await rerender(undefined);
  expect(generateAutoTagsAsync).toHaveBeenCalledTimes(1);
});
