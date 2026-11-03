import { act, renderHook } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { useBoardSelection } from '@/hooks/useBoardSelection';
const mockRestore = jest.fn();
const mockDelete = jest.fn();
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/library/storage', () => ({
  getSourceId: (source: { name: string }) => source.name,
  releaseDeletedItemBackups: jest.fn(),
  LibraryRecoveryError: class extends Error {},
}));
const item = {
  id: 'one',
  type: 'note' as const,
  text: 'Note',
  createdAt: '',
  updatedAt: '',
  version: 1 as const,
};
const inputs = (name = 'one') => ({
  source: { kind: 'local' as const, name },
  state: { status: 'ready' as const, result: { items: [item], issues: [], pendingDownloads: 0 } },
  deleteItems: mockDelete,
  restoreItems: mockRestore,
  updateItems: jest.fn(),
  setItemsPinned: jest.fn(),
  activeFolderKind: null,
  activeFolderKey: null,
  scrollToTop: jest.fn(),
});
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockDelete.mockResolvedValue([{ id: 'one', jsonText: '{}' }]);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('keeps the undo backup after a restore failure and permits retry', async () => {
  const view = await renderHook(() => useBoardSelection(inputs()));
  await act(async () => view.result.current.handleCardLongPress(item));
  let deletion!: Promise<void>;
  await act(async () => {
    deletion = view.result.current.handleDeleteSelected();
    jest.advanceTimersByTime(400);
  });
  await act(async () => {
    jest.advanceTimersByTime(50);
    await deletion;
  });
  mockRestore.mockRejectedValueOnce(new Error('storage')).mockResolvedValueOnce(undefined);
  let restore!: Promise<void>;
  await act(async () => {
    restore = view.result.current.handleRestore();
    jest.advanceTimersByTime(50);
    await restore;
  });
  expect(view.result.current.restoreBackup).toHaveLength(1);
  expect(view.result.current.recoveryFailed).toBe(true);
  await act(async () => {
    restore = view.result.current.handleRestore();
    jest.advanceTimersByTime(50);
    await restore;
  });
  expect(view.result.current.restoreBackup).toBeNull();
  expect(mockRestore).toHaveBeenCalledTimes(2);
});

it('cancels deferred deletion and clears selection when switching libraries', async () => {
  const view = await renderHook((name: string) => useBoardSelection(inputs(name)), {
    initialProps: 'one',
  });
  await act(async () => view.result.current.handleCardLongPress(item));
  let deletion!: Promise<void>;
  await act(async () => {
    deletion = view.result.current.handleDeleteSelected();
  });
  await view.rerender('two');
  await act(async () => {
    jest.advanceTimersByTime(1000);
    await deletion;
  });
  expect(mockDelete).not.toHaveBeenCalled();
  expect(view.result.current.selectedCardIds.size).toBe(0);
  expect(view.result.current.isEditing).toBe(false);
});
