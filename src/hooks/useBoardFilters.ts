import { useCallback, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { translate } from '@/lib/i18n';
import { matchesAddedDay, parseDayKey } from '@/lib/library/activity';
import { filterArchivedItems, isArchived } from '@/lib/library/archive';
import { matchesStatus, STATUS_FOLDERS } from '@/lib/library/organize';
import type { LibraryItemType, MediaProgressStatus } from '@/lib/library/types';
import type { LibraryContextValue } from './useLibrary';
import type { useBoardCapture } from './useBoardCapture';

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
  const [selectedStatus, setSelectedStatus] = useState<{
    status: MediaProgressStatus;
    folderId: string;
  } | null>(null);
  const addedDate = parseDayKey(addedOn);
  const [previousSource, setPreviousSource] = useState(sourceKey);
  if (previousSource !== sourceKey) {
    setPreviousSource(sourceKey);
    setShowArchived(false);
    setSelectedType(null);
    setSelectedStatus(null);
  }
  const resetBoardFilters = useCallback(() => {
    setSelectedType(null);
    setSelectedStatus(null);
    setShowArchived(false);
    router.setParams({ folderKind: '', folderKey: '', addedOn: '' });
  }, []);
  const activeDay = addedDate ? addedOn : null;
  const clearDateFilter = useCallback(() => router.setParams({ addedOn: '' }), []);
  const activeFolderKind =
    folderKey && (folderKind === 'status' || folderKind === 'tag') ? folderKind : null;
  const activeFolderKey = activeFolderKind ? folderKey : null;
  const folderLabel =
    activeFolderKind === 'status'
      ? translate(STATUS_FOLDERS.find((folder) => folder.key === activeFolderKey)?.title ?? '')
      : activeFolderKey;

  const clearFolderFilter = useCallback(() => {
    setSelectedType(null);
    router.setParams({ folderKind: '', folderKey: '' });
  }, []);
  const handleSearchChange = useCallback((text: string) => setSearchQuery(text), [setSearchQuery]);
  const isSearching = searchQuery.trim().length > 0;
  const folderId = `${sourceKey}:${activeFolderKind ? `${activeFolderKind}:${activeFolderKey}` : ''}:${activityToken ?? ''}`;
  const activeType = searchType ?? (selectedType?.folderId === folderId ? selectedType.type : null);
  const activeStatus =
    activeFolderKind === 'status'
      ? (activeFolderKey as MediaProgressStatus)
      : selectedStatus?.folderId === folderId
        ? selectedStatus.status
        : null;
  const hasActiveFilter =
    isSearching ||
    activeType !== null ||
    activeFolderKind !== null ||
    searchTag !== null ||
    activeDay !== null ||
    activeStatus !== null ||
    showArchived;

  const handleTypeFilter = useCallback(
    (type: LibraryItemType | null) => {
      if (searchType) setSearchQuery('');
      setSelectedType(type && activeType !== type ? { type, folderId } : null);
    },
    [activeType, folderId, searchType, setSearchQuery]
  );

  const handleStatusFilter = useCallback(
    (status: MediaProgressStatus | null) => {
      const targetFolderId =
        activeFolderKind === 'status' ? `${sourceKey}::${activityToken ?? ''}` : folderId;
      if (activeFolderKind === 'status') {
        router.setParams({ folderKind: '', folderKey: '' });
      }
      setSelectedStatus(
        status && activeStatus !== status ? { status, folderId: targetFolderId } : null
      );
    },
    [activeFolderKind, activeStatus, activityToken, folderId, sourceKey]
  );

  const displayedItems = useMemo(() => {
    if (state.status !== 'ready') return [];
    if (!hasActiveFilter) return filterArchivedItems(state.result.items, showArchived);
    const matches =
      activeType || (isSearching && !searchType)
        ? searchItems({
            ...(activeType ? { type: activeType } : {}),
            ...(isSearching && !searchType ? { searchQuery } : {}),
          })
        : state.result.items;
    return matches.filter(
      (item) =>
        (showArchived ? isArchived(item) : !isArchived(item)) &&
        (!activeStatus || matchesStatus(item, activeStatus)) &&
        (!activeDay || matchesAddedDay(item, activeDay)) &&
        (!searchTag || item.tags?.some((tag) => tag.trim() === searchTag && tag !== 'Archived')) &&
        (activeFolderKind !== 'status' ||
          matchesStatus(item, activeFolderKey as MediaProgressStatus)) &&
        (activeFolderKind !== 'tag' || item.tags?.some((tag) => tag.trim() === activeFolderKey))
    );
  }, [
    state,
    hasActiveFilter,
    activeDay,
    activeType,
    activeStatus,
    isSearching,
    searchQuery,
    searchType,
    searchTag,
    searchItems,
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
    activeStatus,
    hasActiveFilter,
    handleTypeFilter,
    handleStatusFilter,
    displayedItems,
    resetBoardFilters,
  };
}
