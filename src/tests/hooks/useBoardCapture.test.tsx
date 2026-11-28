import { Platform } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useBoardCapture } from '@/hooks/useBoardCapture';
let mockRoute: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockRoute,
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

it('opens capture choices on the board and closes them when a form opens', async () => {
  const view = await renderHook(() => useBoardCapture());

  await act(async () => view.result.current.requestControlAction({ item: 'all' }));
  expect(view.result.current.isAddMenuOpen).toBe(true);

  await act(async () => view.result.current.requestControlAction({ item: 'note' }));
  expect(view.result.current.isAddMenuOpen).toBe(false);
  expect(view.result.current.isNoteDrawerOpen).toBe(true);
});

it('opens the requested picker from a control and forwards a picked file to its form', async () => {
  mockRoute = { controlAddItem: 'pdf', controlToken: 'pdf-control' };
  const view = await renderHook(() => useBoardCapture());
  expect(view.result.current.captureInput).toEqual({ item: 'pdf' });
  expect(view.result.current.isAddMenuOpen).toBe(true);
  expect(view.result.current.isPdfModalOpen).toBe(false);

  const pdfAsset = { uri: 'file:///sample.pdf', fileName: 'sample.pdf' };
  await act(async () => view.result.current.requestControlAction({ item: 'pdf', pdfAsset }));
  expect(view.result.current.isPdfModalOpen).toBe(true);
  expect(view.result.current.pendingPdf).toEqual(pdfAsset);
  expect(view.result.current.isAddMenuOpen).toBe(false);
  await act(async () => view.result.current.closeAddModal('pdf'));
  await view.rerender(undefined);
  expect(view.result.current.captureInput).toBeNull();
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
