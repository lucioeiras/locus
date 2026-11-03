import { act, renderHook } from '@testing-library/react-native';
import { useBoardFilters } from '@/hooks/useBoardFilters';
import type { LibraryItem } from '@/lib/library/types';
jest.mock('expo-router', () => ({ router: { setParams: jest.fn() } }));
const cards: LibraryItem[] = [
  {
    id: 'one',
    type: 'book',
    title: 'Book',
    isbn: '123',
    authors: [],
    tags: ['topic'],
    progressStatus: 'completed',
    createdAt: '2026-01-01T12:00:00Z',
    updatedAt: '',
    version: 1,
  },
  {
    id: 'two',
    type: 'note',
    text: 'Note',
    tags: ['topic'],
    createdAt: '2026-01-02T12:00:00Z',
    updatedAt: '',
    version: 1,
  },
  {
    id: 'three',
    type: 'book',
    title: 'Archived',
    isbn: '123',
    authors: [],
    archivedAt: '2026-01-03',
    progressStatus: 'completed',
    createdAt: '2026-01-01T12:00:00Z',
    updatedAt: '',
    version: 1,
  },
];
const base = {
  state: { status: 'ready' as const, result: { items: cards, issues: [], pendingDownloads: 0 } },
  searchItems: ({ type }: { type?: string }) => cards.filter((card) => !type || card.type === type),
  searchQuery: '',
  searchTag: null,
  searchType: null,
  setSearchQuery: jest.fn(),
  sourceKey: 'one',
};

it('combines type, tag, status, folder and date filters without archived cards leaking in', async () => {
  const view = await renderHook(() =>
    useBoardFilters({
      ...base,
      searchType: 'book',
      searchTag: 'topic',
      folderKind: 'status',
      folderKey: 'completed',
      addedOn: '2026-01-01',
    })
  );
  expect(view.result.current.displayedItems.map((card) => card.id)).toEqual(['one']);
});

it('ignores invalid date filters and resets local selection on source changes', async () => {
  const view = await renderHook(
    (sourceKey: string) => useBoardFilters({ ...base, sourceKey, addedOn: 'invalid' }),
    { initialProps: 'one' }
  );
  expect(view.result.current.activeDay).toBeNull();
  await act(async () => view.result.current.handleTypeFilter('book'));
  expect(view.result.current.activeType).toBe('book');
  await act(async () => view.result.current.setShowArchived(true));
  expect(view.result.current.displayedItems.map((card) => card.id)).toEqual(['three']);
  await view.rerender('two');
  expect(view.result.current.activeType).toBeNull();
  expect(view.result.current.showArchived).toBe(false);
});
