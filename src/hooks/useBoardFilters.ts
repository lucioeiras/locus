import { useCallback, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { matchesAddedDay, parseDayKey } from '@/lib/library/activity';
import { filterArchivedItems, isArchived } from '@/lib/library/archive';
import type { LibraryItemType } from '@/lib/library/types';
import type { LibraryContextValue } from './useLibrary';
import type { useBoardCapture } from './useBoardCapture';
import { useSettledValue } from './useSettledValue';
import { APPROXIMATE_SEARCH_DELAY_MS } from '@/lib/library/fuzzySearch';

type Route = Partial<
  Pick<ReturnType<typeof useBoardCapture>, 'folderKind' | 'folderKey' | 'addedOn' | 'activityToken'>
>;
type Inputs = Pick<
  LibraryContextValue,
  'state' | 'searchItems' | 'searchQuery' | 'searchTag' | 'searchType' | 'setSearchQuery'
> &
  Route & { sourceKey: string };
export function useBoardFilters({
  state,
  searchItems,
  searchQuery,
  searchTag,
  searchType,
  setSearchQuery,
  folderKind,
  folderKey,
  addedOn,
  activityToken,
  sourceKey,
}: Inputs) {
  const [showArchived, setShowArchived] = useState(false);
  const [selectedType, setSelectedType] = useState<{
    type: LibraryItemType;
    folderId: string;
  } | null>(null);
  const addedDate = parseDayKey(addedOn);
  const [previousSource, setPreviousSource] = useState(sourceKey);
  if (previousSource !== sourceKey) {
    setPreviousSource(sourceKey);
    setShowArchived(false);
    setSelectedType(null);
  }
  const resetBoardFilters = useCallback(() => {
    setSelectedType(null);
    setShowArchived(false);
    router.setParams({ folderKind: '', folderKey: '', addedOn: '' });
  }, []);
  const activeDay = addedDate ? addedOn : null;
  const clearDateFilter = useCallback(() => router.setParams({ addedOn: '' }), []);
  const activeFolderKind = folderKey && folderKind === 'tag' ? folderKind : null;
  const activeFolderKey = activeFolderKind ? folderKey : null;
  const folderLabel = activeFolderKey;

  const clearFolderFilter = useCallback(() => {
    setSelectedType(null);
    router.setParams({ folderKind: '', folderKey: '' });
  }, []);
  const handleSearchChange = useCallback((text: string) => setSearchQuery(text), [setSearchQuery]);
  const isSearching = searchQuery.trim().length > 0;
  // Exact matches show on every keystroke; typo matches once typing pauses.
  const settledQuery = useSettledValue(searchQuery, APPROXIMATE_SEARCH_DELAY_MS);
  const approximate = settledQuery === searchQuery;
  const folderId = `${sourceKey}:${activeFolderKind ? `${activeFolderKind}:${activeFolderKey}` : ''}:${activityToken ?? ''}`;
  const activeType = searchType ?? (selectedType?.folderId === folderId ? selectedType.type : null);
  const hasActiveFilter =
    isSearching ||
    activeType !== null ||
    activeFolderKind !== null ||
    searchTag !== null ||
    activeDay !== null ||
    showArchived;

  const handleTypeFilter = useCallback(
    (type: LibraryItemType | null) => {
      if (searchType) setSearchQuery('');
      setSelectedType(type && activeType !== type ? { type, folderId } : null);
    },
    [activeType, folderId, searchType, setSearchQuery]
  );

  const displayedItems = useMemo(() => {
    if (state.status !== 'ready') return [];
    if (!hasActiveFilter) return filterArchivedItems(state.result.items, showArchived);
    const matches =
      activeType || (isSearching && !searchType)
        ? searchItems(
            {
              ...(activeType ? { type: activeType } : {}),
              ...(isSearching && !searchType ? { searchQuery } : {}),
            },
            { approximate }
          )
        : state.result.items;
    return matches.filter(
      (item) =>
        (showArchived ? isArchived(item) : !isArchived(item)) &&
        (!activeDay || matchesAddedDay(item, activeDay)) &&
        (!searchTag || item.tags?.some((tag) => tag.trim() === searchTag && tag !== 'Archived')) &&
        (activeFolderKind !== 'tag' || item.tags?.some((tag) => tag.trim() === activeFolderKey))
    );
  }, [
    state,
    hasActiveFilter,
    activeDay,
    activeType,
    isSearching,
    searchQuery,
    searchType,
    searchTag,
    searchItems,
    approximate,
    activeFolderKind,
    activeFolderKey,
    showArchived,
  ]);

  return {
    isSearching,
    showArchived,
    setShowArchived,
    activeDay,
    clearDateFilter,
    activeFolderKind,
    activeFolderKey,
    folderLabel,
    clearFolderFilter,
    handleSearchChange,
    activeType,
    hasActiveFilter,
    handleTypeFilter,
    displayedItems,
    resetBoardFilters,
  };
}
