import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { translate } from '@/lib/i18n';
import { archiveUpdates, filterArchivedItems, isArchived } from '@/lib/library/archive';
import { getPinnedItems, MAX_PINNED_ITEMS, movePinnedItem } from '@/lib/library/pinned';
import {
  getSourceId,
  LibraryRecoveryError,
  releaseDeletedItemBackups,
  type DeletedItemBackup,
} from '@/lib/library/storage';
import type { LibraryItem } from '@/lib/library/types';
import type { LibraryDataValue } from './useLibrary';

type Inputs = Pick<
  LibraryDataValue,
  'source' | 'state' | 'deleteItems' | 'restoreItems' | 'updateItems' | 'setItemsPinned'
> & {
  activeFolderKind: 'status' | 'tag' | null;
  activeFolderKey: string | null | undefined;
  scrollToTop: () => void;
};
export function useBoardSelection({
  source,
  state,
  deleteItems,
  restoreItems,
  updateItems,
  setItemsPinned,
  activeFolderKind,
  activeFolderKey,
  scrollToTop,
}: Inputs) {
  const [isEditing, setIsEditing] = useState(false);
  const [isFolderPickerOpen, setIsFolderPickerOpen] = useState(false);
  const [selectedCardIds, setSelectedCardIds] = useState<Set<string>>(new Set());
  const [exitingCardIds, setExitingCardIds] = useState<Set<string>>(new Set());
  const [enteringCardIds, setEnteringCardIds] = useState<Set<string>>(new Set());
  const [animateReorder, setAnimateReorder] = useState(false);
  const [optimisticPinnedOrder, setOptimisticPinnedOrder] = useState<string[] | null>(null);
  const [restoreBackup, setRestoreBackup] = useState<DeletedItemBackup[] | null>(null);
  const [isToastVisible, setIsToastVisible] = useState(false);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const restoringRef = useRef(false);
  const sourceKey = getSourceId(source);
  const lifetime = useRef(0);
  const currentSource = useRef(sourceKey);
  useLayoutEffect(() => {
    lifetime.current += 1;
    currentSource.current = sourceKey;
    restoringRef.current = false;
    return () => {
      lifetime.current += 1;
    };
  }, [sourceKey]);
  const [previousSource, setPreviousSource] = useState(sourceKey);
  if (previousSource !== sourceKey) {
    setPreviousSource(sourceKey);
    setIsEditing(false);
    setIsFolderPickerOpen(false);
    setSelectedCardIds(new Set());
    setExitingCardIds(new Set());
    setEnteringCardIds(new Set());
    setAnimateReorder(false);
    setOptimisticPinnedOrder(null);
    setRestoreBackup(null);
    setIsToastVisible(false);
    setRecoveryFailed(false);
    setRestoring(false);
  }
  const toggleCardSelection = useCallback((itemId: string) => {
    setSelectedCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  }, []);

  const handleCardLongPress = useCallback(
    (item: LibraryItem) => {
      if (!isEditing) {
        setIsEditing(true);
        setSelectedCardIds(new Set([item.id]));
      } else {
        toggleCardSelection(item.id);
      }
    },
    [isEditing, toggleCardSelection]
  );

  const handleCardPress = useCallback(
    (item: LibraryItem) => {
      if (isEditing) {
        toggleCardSelection(item.id);
      } else {
        router.push({
          pathname: '/card/[id]',
          params: { id: item.id },
        });
      }
    },
    [isEditing, toggleCardSelection]
  );

  const handleCancelEdition = useCallback(() => {
    setIsEditing(false);
    setSelectedCardIds(new Set());
  }, []);

  const handleDeleteSelected = useCallback(async () => {
    const generation = lifetime.current;
    const isCurrent = () => currentSource.current === sourceKey && lifetime.current === generation;
    if (!isCurrent()) return;
    const idsToDelete = Array.from(selectedCardIds);
    if (idsToDelete.length === 0) return;

    try {
      setIsEditing(false);
      setSelectedCardIds(new Set());
      setExitingCardIds(new Set(idsToDelete));
      await new Promise<void>((resolve) => setTimeout(resolve, 360));
      if (!isCurrent()) return;

      setAnimateReorder(true);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!isCurrent()) return;
      const deletion = deleteItems(idsToDelete);
      setTimeout(() => {
        if (isCurrent()) setAnimateReorder(false);
      }, 320);
      const backups = await deletion;
      if (!isCurrent()) return;
      setExitingCardIds(new Set());

      if (backups.length > 0) {
        setRestoreBackup(backups);
        setRecoveryFailed(false);
        setIsToastVisible(true);
      }
    } catch (error) {
      if (!isCurrent()) return;
      setAnimateReorder(false);
      setExitingCardIds(new Set());
      if (error instanceof LibraryRecoveryError) {
        setRestoreBackup(error.backups);
        setRecoveryFailed(true);
        setIsToastVisible(true);
      }
      Alert.alert(
        translate('Error'),
        error instanceof Error ? translate(error.message) : translate('Failed to delete cards')
      );
    }
  }, [deleteItems, selectedCardIds, sourceKey]);

  const handleRemoveSelectedFromFolder = useCallback(async () => {
    const generation = lifetime.current;
    const isCurrent = () => currentSource.current === sourceKey && lifetime.current === generation;
    if (!isCurrent()) return;
    if (activeFolderKind !== 'tag' || !activeFolderKey || selectedCardIds.size === 0) return;
    const selected =
      state.status === 'ready'
        ? state.result.items.filter((item) => selectedCardIds.has(item.id))
        : [];
    try {
      await updateItems(
        selected.map((item) => ({
          itemId: item.id,
          updates: { tags: item.tags?.filter((tag) => tag.trim() !== activeFolderKey) ?? [] },
        }))
      );
      if (isCurrent()) handleCancelEdition();
    } catch (error) {
      if (!isCurrent()) return;
      Alert.alert(
        translate('Could not remove cards from folder'),
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  }, [
    activeFolderKind,
    activeFolderKey,
    selectedCardIds,
    state,
    updateItems,
    handleCancelEdition,
    sourceKey,
  ]);

  const handleRestore = useCallback(async () => {
    const generation = lifetime.current;
    const isCurrent = () => currentSource.current === sourceKey && lifetime.current === generation;
    if (!isCurrent()) return;
    if (!restoreBackup || restoreBackup.length === 0 || restoringRef.current) return;
    restoringRef.current = true;
    setRestoring(true);
    try {
      const backups = restoreBackup;
      setIsToastVisible(false);
      setEnteringCardIds(new Set(backups.map((backup) => backup.id)));
      setAnimateReorder(true);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (!isCurrent()) return;
      await restoreItems(backups);
      if (!isCurrent()) return;
      setRestoreBackup(null);
      setTimeout(() => {
        if (!isCurrent()) return;
        setEnteringCardIds(new Set());
        setAnimateReorder(false);
      }, 360);
    } catch (error) {
      if (!isCurrent()) return;
      setEnteringCardIds(new Set());
      setAnimateReorder(false);
      if (error instanceof LibraryRecoveryError) setRestoreBackup(error.backups);
      setIsToastVisible(true);
      setRecoveryFailed(true);
      Alert.alert(
        translate('Error'),
        error instanceof Error ? translate(error.message) : translate('Failed to restore cards')
      );
    } finally {
      if (isCurrent()) {
        restoringRef.current = false;
        setRestoring(false);
      }
    }
  }, [restoreBackup, restoreItems, sourceKey]);

  const handleDismissToast = useCallback(() => {
    if (recoveryFailed || restoringRef.current) return;
    if (restoreBackup) releaseDeletedItemBackups(source, restoreBackup);
    setIsToastVisible(false);
    setRestoreBackup(null);
  }, [source, restoreBackup, recoveryFailed]);

  const selectedItems = useMemo(
    () =>
      state.status === 'ready'
        ? state.result.items.filter((item) => selectedCardIds.has(item.id))
        : [],
    [state, selectedCardIds]
  );

  const persistedPinnedItems = useMemo(
    () =>
      state.status === 'ready'
        ? filterArchivedItems(getPinnedItems(state.result.items), false)
        : [],
    [state]
  );
  const pinnedItems = useMemo(() => {
    if (!optimisticPinnedOrder) return persistedPinnedItems;
    const itemsById = new Map(persistedPinnedItems.map((item) => [item.id, item]));
    const reordered = optimisticPinnedOrder
      .map((itemId) => itemsById.get(itemId))
      .filter((item): item is LibraryItem => Boolean(item));
    const includedIds = new Set(reordered.map((item) => item.id));
    return [...reordered, ...persistedPinnedItems.filter((item) => !includedIds.has(item.id))];
  }, [optimisticPinnedOrder, persistedPinnedItems]);

  const selectedPinnedCount = selectedItems.filter((item) => item.pinnedAt).length;
  const selectedUnpinnedCount = selectedItems.length - selectedPinnedCount;
  const canPinSelected =
    selectedUnpinnedCount > 0 && pinnedItems.length + selectedUnpinnedCount <= MAX_PINNED_ITEMS;
  const pinActionLabel = canPinSelected
    ? 'Pin selected cards'
    : selectedPinnedCount > 0
      ? 'Unpin selected cards'
      : undefined;

  const handleToggleSelectedPins = useCallback(async () => {
    const generation = lifetime.current;
    const isCurrent = () => currentSource.current === sourceKey && lifetime.current === generation;
    if (!isCurrent()) return;
    if (!pinActionLabel) return;
    try {
      const succeeded = await setItemsPinned(
        Array.from(selectedCardIds),
        pinActionLabel === 'Pin selected cards'
      );
      if (!isCurrent()) return;
      if (!succeeded) Alert.alert(translate('Could not update pinned cards'));
      else if (pinActionLabel === 'Pin selected cards') {
        if (isCurrent()) handleCancelEdition();
        scrollToTop();
      }
    } catch (error) {
      if (!isCurrent()) return;
      Alert.alert(
        translate('Error'),
        error instanceof Error ? error.message : 'Could not update pinned cards'
      );
    }
  }, [
    handleCancelEdition,
    pinActionLabel,
    selectedCardIds,
    setItemsPinned,
    scrollToTop,
    sourceKey,
  ]);

  const selectedArchivedCount = selectedItems.filter(isArchived).length;
  const archiveActionLabel =
    selectedItems.length > 0 && selectedArchivedCount === selectedItems.length
      ? 'Unarchive selected cards'
      : 'Archive selected cards';
  const handleToggleSelectedArchive = useCallback(async () => {
    const generation = lifetime.current;
    const isCurrent = () => currentSource.current === sourceKey && lifetime.current === generation;
    if (!isCurrent()) return;
    if (!selectedItems.length) return;
    const shouldUnarchive = selectedItems.every(isArchived);
    const archivedAt = new Date().toISOString();
    try {
      await updateItems(
        selectedItems.map((item) => ({
          itemId: item.id,
          updates: archiveUpdates(item, shouldUnarchive ? null : archivedAt),
        }))
      );
      if (isCurrent()) handleCancelEdition();
    } catch (error) {
      if (!isCurrent()) return;
      Alert.alert(
        translate('Error'),
        error instanceof Error ? error.message : 'Could not archive cards'
      );
    }
  }, [selectedItems, updateItems, handleCancelEdition, sourceKey]);

  const handleReorderPinnedItem = useCallback(
    async (itemId: string, targetIndex: number) => {
      const generation = lifetime.current;
      const isCurrent = () =>
        currentSource.current === sourceKey && lifetime.current === generation;
      if (!isCurrent()) return;
      const reordered = movePinnedItem(pinnedItems, itemId, targetIndex);
      if (reordered.every((item, index) => item.id === pinnedItems[index]?.id)) return;
      setOptimisticPinnedOrder(reordered.map((item) => item.id));
      const firstPinnedAt = Date.now();
      try {
        await updateItems(
          reordered.map((item, index) => ({
            itemId: item.id,
            updates: {
              pinnedAt: new Date(firstPinnedAt + index).toISOString(),
            },
          }))
        );
      } catch (error) {
        if (!isCurrent()) return;
        Alert.alert(
          translate('Error'),
          error instanceof Error ? error.message : 'Could not reorder pinned cards'
        );
      } finally {
        if (isCurrent()) setOptimisticPinnedOrder(null);
      }
    },
    [pinnedItems, updateItems, sourceKey]
  );

  const handleRemovePinnedItem = useCallback(
    async (itemId: string) => {
      const generation = lifetime.current;
      const isCurrent = () =>
        currentSource.current === sourceKey && lifetime.current === generation;
      if (!isCurrent()) return;
      try {
        const succeeded = await setItemsPinned([itemId], false);
        if (!isCurrent()) return;
        if (!succeeded) Alert.alert(translate('Could not remove pinned card'));
      } catch (error) {
        if (!isCurrent()) return;
        Alert.alert(
          translate('Error'),
          error instanceof Error ? error.message : 'Could not remove pinned card'
        );
      }
    },
    [setItemsPinned, sourceKey]
  );

  return {
    isEditing,
    isFolderPickerOpen,
    setIsFolderPickerOpen,
    selectedCardIds,
    exitingCardIds,
    enteringCardIds,
    animateReorder,
    setAnimateReorder,
    restoreBackup,
    isToastVisible,
    recoveryFailed,
    restoring,
    selectedItems,
    pinnedItems,
    pinActionLabel,
    archiveActionLabel,
    handleCardPress,
    handleCardLongPress,
    handleCancelEdition,
    handleDeleteSelected,
    handleRemoveSelectedFromFolder,
    handleRestore,
    handleDismissToast,
    handleToggleSelectedPins,
    handleToggleSelectedArchive,
    handleReorderPinnedItem,
    handleRemovePinnedItem,
  };
}
