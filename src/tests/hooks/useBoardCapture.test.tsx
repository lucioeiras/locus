import { Platform } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useBoardCapture } from '@/hooks/useBoardCapture';
let mockRoute: Record<string, string> = {};
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockRoute,
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
}));
beforeEach(() => {
  mockRoute = {};
  jest.clearAllMocks();
});

it('queues a new capture until the previous modal dismisses and consumes the token once', async () => {
  mockRoute = { controlAddItem: 'tvshow', controlToken: 'one' };
  const view = await renderHook(() => useBoardCapture());
  expect(view.result.current.isTvShowModalOpen).toBe(true);
  mockRoute = { controlAddItem: 'note', controlToken: 'two' };
  await view.rerender(undefined);
  expect(view.result.current.isTvShowModalOpen).toBe(false);
  expect(view.result.current.isNoteDrawerOpen).toBe(false);
  await act(async () => view.result.current.handleAddModalDismiss());
  expect(view.result.current.isNoteDrawerOpen).toBe(true);
  await act(async () => view.result.current.closeAddModal('note'));
  await view.rerender(undefined);
  expect(view.result.current.isNoteDrawerOpen).toBe(false);
});

it('ignores invalid image payloads and limits compatible selections', async () => {
  mockRoute = { newImageAssets: 'null', newImageTimestamp: 'one' };
  const view = await renderHook(() => useBoardCapture());
  expect(view.result.current.isImageModalOpen).toBe(false);
  mockRoute = {
    newImageAssets: JSON.stringify([
      null,
      {},
      ...Array.from({ length: 15 }, (_, i) => ({ uri: `file:///${i}.jpg` })),
    ]),
    newImageTimestamp: 'two',
  };
  await view.rerender(undefined);
  expect(view.result.current.pendingImages).toHaveLength(10);
});

it('closes old-space forms and clears deferred capture on source change', async () => {
  mockRoute = { newNote: 'one' };
  const view = await renderHook((source: string) => useBoardCapture(source), {
    initialProps: 'one',
  });
  expect(view.result.current.isNoteDrawerOpen).toBe(true);
  await view.rerender('two');
  expect(view.result.current.isNoteDrawerOpen).toBe(false);
  await act(async () => view.result.current.handleAddModalDismiss());
  expect(view.result.current.isNoteDrawerOpen).toBe(false);
});

it('opens queued capture on web without relying on native onDismiss', async () => {
  const previous = Platform.OS;
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
  try {
    mockRoute = { controlAddItem: 'book', controlToken: 'one' };
    const view = await renderHook(() => useBoardCapture());
    mockRoute = { controlAddItem: 'note', controlToken: 'two' };
    await view.rerender(undefined);
    expect(view.result.current.isBookModalOpen).toBe(false);
    expect(view.result.current.isNoteDrawerOpen).toBe(true);
  } finally {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: previous });
  }
});
