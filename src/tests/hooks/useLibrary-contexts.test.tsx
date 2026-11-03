import { act, render, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import {
  LibraryProvider,
  useLibraryData,
  useLibrarySearch,
  useLibrarySearchActions,
} from '@/hooks/useLibrary';
import { loadLibrary, type LoadResult, type LibrarySource } from '@/lib/library/storage';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/lib/library/cache', () => ({}));
jest.mock('@/lib/library/storage', () => ({
  getSavedLibrarySource: jest.fn().mockResolvedValue({ kind: 'local' }),
  getRecentFolders: jest.fn().mockResolvedValue([]),
  resolveFolderSource: (source: unknown) => source,
  getSourceId: (source: LibrarySource) => (source.kind === 'local' ? 'local' : source.uri),
  getLibraryDirectory: () => ({ uri: 'file:///library', exists: false }),
  getFolderDisplayName: () => 'Library',
  loadLibrary: jest.fn(),
  saveLibrarySource: jest.fn().mockResolvedValue(undefined),
  saveRecentFolder: jest.fn().mockResolvedValue([]),
}));
let data: ReturnType<typeof useLibraryData>;
let search: ReturnType<typeof useLibrarySearch>;
let dataRenders = 0;
let actionRenders = 0;
function DataConsumer() {
  const value = useLibraryData();
  useEffect(() => {
    dataRenders++;
    data = value;
  });
  return null;
}
function SearchConsumer() {
  const value = useLibrarySearch();
  useEffect(() => {
    search = value;
  }, [value]);
  return null;
}
function ActionConsumer() {
  useLibrarySearchActions();
  useEffect(() => {
    actionRenders++;
  });
  return null;
}
const result = (id: string): LoadResult => ({
  items: [{ id, type: 'note' as const, text: id, version: 1, createdAt: '', updatedAt: '' }],
  issues: [],
  pendingDownloads: 0,
});
const open = () =>
  render(
    <LibraryProvider>
      <DataConsumer />
      <SearchConsumer />
      <ActionConsumer />
    </LibraryProvider>
  );
beforeEach(() => {
  dataRenders = 0;
  actionRenders = 0;
  jest.clearAllMocks();
  jest.mocked(loadLibrary).mockResolvedValue(result('one'));
});

it('does not re-render data or search-action consumers on each keystroke', async () => {
  await open();
  await waitFor(() => expect(data.state.status).toBe('ready'));
  const before = { data: dataRenders, actions: actionRenders };
  for (const text of ['a', 'ab', 'abc']) await act(async () => search.setSearchQuery(text));
  expect(search.searchQuery).toBe('abc');
  expect(dataRenders).toBe(before.data);
  expect(actionRenders).toBe(before.actions);
});

it('does not let a late load or refresh from the previous library replace the new one', async () => {
  let release!: (value: ReturnType<typeof result>) => void;
  jest
    .mocked(loadLibrary)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        })
    )
    .mockResolvedValue(result('two'));
  await open();
  await waitFor(() => expect(data.isInitialized).toBe(true));
  await act(async () => {
    data.setSource({ kind: 'folder', uri: 'file:///two' });
  });
  await waitFor(() =>
    expect(data.state).toMatchObject({ status: 'ready', result: { items: [{ id: 'two' }] } })
  );
  await act(async () => {
    release(result('one'));
  });
  expect(data.state).toMatchObject({ status: 'ready', result: { items: [{ id: 'two' }] } });
});
