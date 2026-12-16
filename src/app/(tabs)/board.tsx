import { useBoardSelection } from '@/hooks/useBoardSelection';
import { useBoardFilters } from '@/hooks/useBoardFilters';
import { useBoardDateGrouping } from '@/hooks/useBoardDateGrouping';
import { getSourceId } from '@/lib/library/storage';
import { useBoardCapture } from '@/hooks/useBoardCapture';
import { useAppTheme } from '@/lib/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FlashList, type FlashListRef, type ListRenderItemInfo } from '@shopify/flash-list';
import { BlurTargetView } from 'expo-blur';
import { router, useFocusEffect } from 'expo-router';
import { Plus } from '@keyline-icons/react-native/icons/plus';
import { TriangleAlert } from '@keyline-icons/react-native/icons/triangle-alert';
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  type LayoutChangeEvent,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Sortable from 'react-native-sortables';

import { BoardAddMenu } from '@/components/board/BoardAddMenu';
import { BoardAddModals } from '@/components/board/BoardAddModals';
import { BoardDateHeader } from '@/components/board/BoardDateHeader';
import { BoardHeader } from '@/components/board/BoardHeader';
import { BoardPinnedItems } from '@/components/board/BoardPinnedItems';
import { BOARD_FILTER_HEADER_HEIGHT, BoardFilters } from '@/components/board/BoardFilters';
import { ItemCard } from '@/components/cards/ItemCard';
import { ProgressiveBlur } from '@/components/effects/ProgressiveBlur';
import { LocalizedText } from '@/components/LocalizedText';
import { CardSelectionBar } from '@/components/menus/CardSelectionBar';
import {
  clearOverlayIfCurrent,
  useFloatingTabOverlay,
  useTabBarTop,
} from '@/components/menus/FloatingTabOverlay';
import { RestoreToast } from '@/components/menus/RestoreToast';
import { GlassIconButton } from '@/components/GlassIconButton';
import {
  SEARCH_BAR_HEIGHT,
  SEARCH_BAR_VERTICAL_MARGIN,
  SearchBar,
} from '@/components/menus/SearchBar';
import { useLibrary } from '@/hooks/useLibrary';
import { translate, useLocalization } from '@/lib/i18n';
import { CARD_TYPE_LABELS, parseDayKey } from '@/lib/library/activity';
import type { ArchiveRetentionDays } from '@/lib/library/archive';
import { ARCHIVE_RETENTION_STORAGE_KEY } from '@/lib/library/archive';
import { isLinkableItem, type LinkableItem } from '@/lib/library/links';
import { buildBoardRows, isDateHeader, type BoardRow } from '@/lib/library/dateGrouping';
import { type LibraryItem } from '@/lib/library/types';
import { TabSlideTransition } from '@/components/effects/TabSlideTransition';

type BoardGridContextType = {
  lastIndices: { col0: number; col1: number };
  totalItems: number;
  animateReorder: boolean;
  reportItemCol: (index: number, col: number) => void;
};

const BoardGridContext = createContext<BoardGridContextType>({
  lastIndices: { col0: -1, col1: -1 },
  totalItems: 0,
  animateReorder: false,
  reportItemCol: () => {},
});

function BoardScreen() {
  const { colors: themeColors } = useAppTheme();
  const { language } = useLocalization();
  const locale = language === 'pt' ? 'pt-BR' : 'en-US';
  const boardListRef = useRef<FlashListRef<BoardRow>>(null);
  const {
    source,
    currentFolderName,
    state,
    refresh,
    refreshing,
    deleteItems,
    restoreItems,
    searchItems,
    searchQuery,
    searchTag,
    searchType,
    setSearchQuery,
    clearSearchTag,
    updateItem,
    updateItems,
    setItemsPinned,
  } = useLibrary();
  const searchBlurTargetRef = useRef<View>(null);
  const insets = useSafeAreaInsets();
  const tabBarTop = useTabBarTop();
  const headerTop = Math.max(64, insets.top + 8);
  const headerBottom = headerTop + BOARD_FILTER_HEADER_HEIGHT;
  const openSpacePicker = () => {
    Keyboard.dismiss();
    router.push({ pathname: '/', params: { switchSpace: '1' } });
  };
  const setFloatingTabOverlay = useFloatingTabOverlay();
  const [searchRowHeight, setSearchRowHeight] = useState(SEARCH_BAR_HEIGHT);
  // Search pill's bottom edge sits 10pt above the tab bar (row has a 12pt margin).
  const searchBarBottom = tabBarTop - 2;
  const {
    isAddMenuOpen,
    captureInput,
    closeAddMenu,
    requestControlAction,
    isNoteDrawerOpen,
    isLinkModalOpen,
    isBookModalOpen,
    isMusicModalOpen,
    isMovieModalOpen,
    isTvShowModalOpen,
    isGameModalOpen,
    isEntertainmentModalOpen,
    isImageModalOpen,
    pendingImage,
    pendingImages,
    isPdfModalOpen,
    pendingPdf,
    isVideoModalOpen,
    pendingVideo,
    isAudioModalOpen,
    pendingAudio,
    closeAddModal,
    handleAddModalDismiss,
    folderKind,
    folderKey,
    addedOn,
    activityToken,
  } = useBoardCapture(getSourceId(source));
  const openAddMenu = useCallback(() => {
    Keyboard.dismiss();
    requestControlAction({ item: 'all' });
  }, [requestControlAction]);
  const handleSearchRowLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    setSearchRowHeight(nativeEvent.layout.height);
  }, []);
  useFocusEffect(useCallback(() => closeAddMenu, [closeAddMenu]));
  const {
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
  } = useBoardFilters({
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
    sourceKey: getSourceId(source),
  });
  const { dateGrouping, setDateGrouping } = useBoardDateGrouping();
  const boardRows = useMemo(
    () => buildBoardRows(displayedItems, dateGrouping, { mondayFirst: language === 'pt' }),
    [displayedItems, dateGrouping, language]
  );
  const [archiveRetentionDays, setArchiveRetentionDays] = useState<ArchiveRetentionDays>(0);
  useEffect(() => {
    AsyncStorage.getItem(ARCHIVE_RETENTION_STORAGE_KEY)
      .then((stored) => {
        const days = Number(stored);
        if ([7, 30, 90].includes(days)) setArchiveRetentionDays(days as ArchiveRetentionDays);
      })
      .catch(() => {});
  }, []);
  const scrollToTop = useCallback(
    () => boardListRef.current?.scrollToOffset({ offset: 0, animated: true }),
    []
  );
  const {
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
  } = useBoardSelection({
    source,
    state,
    deleteItems,
    restoreItems,
    updateItems,
    setItemsPinned,
    activeFolderKind,
    activeFolderKey,
    scrollToTop,
  });
  const itemColsRef = useRef<Map<number, number>>(new Map());
  const [lastIndices, setLastIndices] = useState<{
    col0: number;
    col1: number;
  }>({
    col0: -1,
    col1: -1,
  });
  const reportItemCol = useCallback(
    (index: number, col: number) => {
      itemColsRef.current.set(index, col);
      const total = boardRows.length;
      if (total === 0) return;

      if (index >= total - 2) {
        let col0 = -1;
        let col1 = -1;
        for (let i = total - 1; i >= 0; i--) {
          const c = itemColsRef.current.get(i);
          if (c === 0 && col0 === -1) col0 = i;
          if (c === 1 && col1 === -1) col1 = i;
          if (col0 !== -1 && col1 !== -1) break;
        }

        setLastIndices((prev) => {
          if (prev.col0 === col0 && prev.col1 === col1) return prev;
          return { col0, col1 };
        });
      }
    },
    [boardRows.length]
  );

  const gridContextValue = useMemo(
    () => ({
      lastIndices,
      totalItems: boardRows.length,
      animateReorder,
      reportItemCol,
    }),
    [lastIndices, boardRows.length, animateReorder, reportItemCol]
  );

  const extraData = useMemo(
    () => ({
      isEditing,
      selectedCardIds,
      searchQuery,
      libraryState: state,
      lastIndices,
      totalItems: boardRows.length,
    }),
    [isEditing, selectedCardIds, searchQuery, lastIndices, boardRows.length, state]
  );

  const linkableItems = useMemo(() => {
    const linkedItems = new Map<string, LinkableItem>();
    if (state.status === 'ready') {
      for (const item of state.result.items) {
        if (isLinkableItem(item)) linkedItems.set(item.id, item);
      }
    }
    return linkedItems;
  }, [state]);

  const handleNoteTextChange = useCallback(
    (itemId: string, text: string) => {
      updateItem(itemId, { text } as Partial<LibraryItem>).catch((error) => {
        Alert.alert(
          translate('Error'),
          error instanceof Error ? error.message : 'Could not update note'
        );
      });
    },
    [updateItem]
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<BoardRow>) =>
      isDateHeader(item) ? (
        <BoardDateHeader header={item} />
      ) : (
        <BoardDeleteAnimatedCard
          isExiting={exitingCardIds.has(item.id)}
          isEntering={enteringCardIds.has(item.id)}
        >
          <ItemCard
            item={item}
            compactAudioWaveform
            linkedItem={
              (item.type === 'note' || item.type === 'quote') && item.linkedItemId
                ? linkableItems.get(item.linkedItemId)
                : undefined
            }
            isEditing={isEditing}
            onNoteTextChange={handleNoteTextChange}
            isSelected={selectedCardIds.has(item.id)}
            onPress={handleCardPress}
            onLongPress={handleCardLongPress}
          />
        </BoardDeleteAnimatedCard>
      ),
    [
      isEditing,
      selectedCardIds,
      exitingCardIds,
      enteringCardIds,
      handleCardPress,
      handleCardLongPress,
      handleNoteTextChange,
      linkableItems,
    ]
  );

  const renderHeader = useCallback(() => {
    if (state.status !== 'ready') return null;
    const hasIssues = state.result.issues.length > 0;
    const hasDownloads = state.result.pendingDownloads > 0;

    return (
      <View
        testID="board-list-header"
        className={hasActiveFilter ? 'mb-2 pb-1' : 'pb-1'}
        style={{ zIndex: 100, elevation: 100 }}
      >
        {showArchived && (
          <Text className="mx-4 mt-2 text-center font-sans text-sm text-gray9">
            {archiveRetentionDays === 0
              ? translate('Archived cards are not deleted automatically.')
              : translate('Archived cards are deleted after %{count} days.', {
                  count: archiveRetentionDays,
                })}
          </Text>
        )}

        {!hasActiveFilter && pinnedItems.length > 0 && (
          <BoardPinnedItems
            items={pinnedItems}
            isEditing={isEditing}
            onPress={handleCardPress}
            onReorder={handleReorderPinnedItem}
            onRemove={handleRemovePinnedItem}
          />
        )}

        {hasIssues && (
          <View className="mb-4 flex-row gap-2 rounded-xl bg-amber3/10 p-3">
            <TriangleAlert size={16} color={themeColors.amber3} />
            <Text className="flex-1 font-sans text-xs text-amber3">
              {state.result.issues.length} <LocalizedText>file(s) skipped:</LocalizedText>{' '}
              {state.result.issues.map((i) => `${i.file} (${i.reason})`).join(', ')}
            </Text>
          </View>
        )}

        {hasDownloads && (
          <Text className="mb-4 font-sans text-xs text-gray7">
            {state.result.pendingDownloads}{' '}
            <LocalizedText>item(s) still downloading from iCloud…</LocalizedText>
          </Text>
        )}
      </View>
    );
  }, [
    state,
    showArchived,
    archiveRetentionDays,
    hasActiveFilter,
    pinnedItems,
    isEditing,
    handleCardPress,
    handleReorderPinnedItem,
    handleRemovePinnedItem,
    themeColors.amber3,
  ]);

  const clearFilters = useCallback(() => {
    setSearchQuery('');
    clearSearchTag();
    resetBoardFilters();
  }, [setSearchQuery, clearSearchTag, resetBoardFilters]);

  const renderEmpty = useCallback(() => {
    if (hasActiveFilter) {
      const typeLabel = activeType ? translate(CARD_TYPE_LABELS[activeType]).toLowerCase() : null;
      const queryLabel = isSearching && !searchType ? searchQuery.trim() : null;
      return (
        <Centered
          title={translate('No results found')}
          message={
            activeDay
              ? translate('No cards added on %{date} match your filters', {
                  date: parseDayKey(activeDay)?.toLocaleDateString(locale) ?? '',
                })
              : typeLabel
                ? translate(queryLabel ? 'No %{type} matching "%{query}"' : 'No %{type}', {
                    type: typeLabel,
                    query: queryLabel ?? '',
                  })
                : activeFolderKind
                  ? translate(
                      searchTag && queryLabel
                        ? 'No cards in %{folder} with tag #%{tag} matching "%{query}"'
                        : searchTag
                          ? 'No cards in %{folder} with tag #%{tag}'
                          : queryLabel
                            ? 'No cards in %{folder} matching "%{query}"'
                            : 'No cards in %{folder}',
                      {
                        folder: folderLabel ?? translate('this folder'),
                        tag: searchTag ?? '',
                        query: queryLabel ?? '',
                      }
                    )
                  : searchTag
                    ? translate(
                        queryLabel
                          ? 'No cards with tag #%{tag} matching "%{query}"'
                          : 'No cards with tag #%{tag}',
                        { tag: searchTag, query: queryLabel ?? '' }
                      )
                    : translate('No cards matching "%{query}"', {
                        query: queryLabel ?? '',
                      })
          }
        >
          <Pressable
            onPress={clearFilters}
            className="mt-6 rounded-full bg-gray4 px-5 py-2.5 active:opacity-80"
          >
            <Text className="font-sans-medium text-sm text-gray11">
              <LocalizedText>Clear filters</LocalizedText>
            </Text>
          </Pressable>
        </Centered>
      );
    }

    return (
      <Centered
        title={translate('Start your collection here')}
        message={translate('Keep everything you want to revisit here')}
      >
        <Pressable
          onPress={openAddMenu}
          accessibilityRole="button"
          className="mt-8 flex-row items-center justify-center gap-2 rounded-full bg-gray13 px-5 py-3"
        >
          <Plus size={18} color={themeColors.gray1} />
          <Text className="font-sans-semibold text-base text-gray1">
            <LocalizedText>Add new item</LocalizedText>
          </Text>
        </Pressable>
      </Centered>
    );
  }, [
    hasActiveFilter,
    activeDay,
    activeType,
    isSearching,
    searchType,
    searchQuery,
    searchTag,
    clearFilters,
    activeFolderKind,
    folderLabel,
    locale,
    themeColors.gray1,
    openAddMenu,
  ]);

  useFocusEffect(
    useCallback(() => {
      const overlay = (
        <>
          <SearchBar
            value={searchQuery}
            onChangeText={handleSearchChange}
            blurTarget={searchBlurTargetRef}
            bottomOffset={searchBarBottom}
            onRowLayout={handleSearchRowLayout}
            trailingAction={
              <GlassIconButton
                testID="board-add-button"
                accessibilityLabel={translate('Add new item')}
                expanded={isAddMenuOpen}
                tintColor={themeColors.gray13}
                size={SEARCH_BAR_HEIGHT}
                icon={<Plus size={28} color={themeColors.gray2} strokeWidth={2} />}
                onPress={openAddMenu}
              />
            }
            filters={[
              ...(activeDay
                ? [
                    {
                      kind: 'date' as const,
                      label: parseDayKey(activeDay)!.toLocaleDateString(locale, {
                        day: 'numeric',
                        month: 'numeric',
                      }),
                      onRemove: clearDateFilter,
                    },
                  ]
                : []),
              ...(activeFolderKind
                ? [
                    {
                      kind: 'folder' as const,
                      label: folderLabel ?? activeFolderKey ?? '',
                      onRemove: clearFolderFilter,
                    },
                  ]
                : []),
              ...(searchTag
                ? [
                    {
                      kind: 'tag' as const,
                      label: searchTag,
                      onRemove: clearSearchTag,
                    },
                  ]
                : []),
            ]}
            visible={state.status === 'ready' && !isEditing}
          />
          <CardSelectionBar
            visible={isEditing}
            selectedCount={selectedCardIds.size}
            bottomOffset={tabBarTop + 11}
            onDelete={handleDeleteSelected}
            onAddToFolder={() => setIsFolderPickerOpen(true)}
            removeFromFolderLabel={
              activeFolderKind === 'tag' ? 'Remove selected cards from folder' : undefined
            }
            onRemoveFromFolder={
              activeFolderKind === 'tag' ? handleRemoveSelectedFromFolder : undefined
            }
            pinActionLabel={pinActionLabel}
            onTogglePin={handleToggleSelectedPins}
            archiveActionLabel={archiveActionLabel}
            onToggleArchive={handleToggleSelectedArchive}
            onCancel={handleCancelEdition}
          />
          <RestoreToast
            visible={isToastVisible && !isEditing}
            persistent={recoveryFailed}
            restoring={restoring}
            count={restoreBackup?.length ?? 0}
            bottomOffset={tabBarTop + 81}
            onRestore={handleRestore}
            onDismiss={handleDismissToast}
          />
          {isAddMenuOpen && state.status === 'ready' && !isEditing && (
            <BoardAddMenu
              top={insets.top + 8}
              bottom={searchBarBottom + SEARCH_BAR_VERTICAL_MARGIN + searchRowHeight + 8}
              blurTarget={searchBlurTargetRef}
              input={captureInput}
              onCapture={requestControlAction}
              onClose={closeAddMenu}
            />
          )}
        </>
      );
      setFloatingTabOverlay(overlay);

      return () => setFloatingTabOverlay((current) => clearOverlayIfCurrent(current, overlay));
    }, [
      setFloatingTabOverlay,
      setIsFolderPickerOpen,
      searchQuery,
      handleSearchChange,
      searchBarBottom,
      searchRowHeight,
      handleSearchRowLayout,
      insets.top,
      tabBarTop,
      activeFolderKind,
      locale,
      folderLabel,
      activeFolderKey,
      clearFolderFilter,
      clearDateFilter,
      activeDay,
      archiveActionLabel,
      handleToggleSelectedArchive,
      searchTag,
      clearSearchTag,
      state.status,
      isEditing,
      selectedCardIds.size,
      pinActionLabel,
      handleToggleSelectedPins,
      handleDeleteSelected,
      handleRemoveSelectedFromFolder,
      handleCancelEdition,
      handleRestore,
      handleDismissToast,
      isToastVisible,
      restoreBackup?.length,
      recoveryFailed,
      restoring,
      themeColors.gray13,
      themeColors.gray2,
      isAddMenuOpen,
      captureInput,
      openAddMenu,
      closeAddMenu,
      requestControlAction,
    ])
  );

  return (
    <View style={{ flex: 1 }} collapsable={false}>
      <Sortable.PortalProvider>
        <View className="flex-1 bg-gray2">
          {state.status === 'loading' && (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator color={themeColors.gray9} />
            </View>
          )}

          {state.status === 'error' && (
            <Centered title={translate("Couldn't open the library")} message={state.error}>
              <Pressable
                onPress={openSpacePicker}
                className="mt-6 rounded-full bg-gray4 px-5 py-2.5 active:opacity-80"
              >
                <Text className="font-sans-medium text-sm text-gray11">
                  <LocalizedText>Choose another folder</LocalizedText>
                </Text>
              </Pressable>
            </Centered>
          )}

          {state.status === 'ready' && (
            <BlurTargetView ref={searchBlurTargetRef} style={{ flex: 1 }}>
              <BoardGridContext.Provider value={gridContextValue}>
                <FlashList<BoardRow>
                  ref={boardListRef}
                  data={boardRows}
                  getItemType={getRowType}
                  overrideItemLayout={overrideRowLayout}
                  renderItem={renderItem}
                  keyExtractor={keyExtractor}
                  numColumns={2}
                  masonry
                  optimizeItemArrangement
                  maintainVisibleContentPosition={{ disabled: true }}
                  extraData={extraData}
                  CellRendererComponent={CellRenderer}
                  contentContainerStyle={{ ...styles.contentContainer, paddingTop: headerBottom }}
                  showsVerticalScrollIndicator={false}
                  keyboardDismissMode="on-drag"
                  keyboardShouldPersistTaps="handled"
                  onScrollBeginDrag={() => setAnimateReorder(false)}
                  onMomentumScrollBegin={() => setAnimateReorder(false)}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={refresh}
                      tintColor={themeColors.gray9}
                      progressViewOffset={headerBottom}
                    />
                  }
                  ListHeaderComponent={renderHeader()}
                  ListEmptyComponent={renderEmpty}
                />
              </BoardGridContext.Provider>
            </BlurTargetView>
          )}

          {state.status === 'ready' && (
            <ProgressiveBlur
              edge="top"
              height={headerBottom + 40}
              darkLayerOpacity={0.9}
              blurTarget={searchBlurTargetRef}
              style={styles.headerBlur}
            />
          )}
          <BoardHeader
            top={headerTop}
            currentSpace={currentFolderName}
            onSwitchSpace={openSpacePicker}
          />
          {state.status === 'ready' && (
            <BoardFilters
              top={headerTop}
              dateGrouping={dateGrouping}
              onSelectDateGrouping={setDateGrouping}
              selectedType={activeType}
              onSelectType={handleTypeFilter}
              showArchived={showArchived}
              onToggleArchived={() => setShowArchived((value) => !value)}
              canClear={hasActiveFilter}
              onClear={clearFilters}
            />
          )}

          <BoardAddModals
            isNoteDrawerOpen={isNoteDrawerOpen}
            isLinkModalOpen={isLinkModalOpen}
            isBookModalOpen={isBookModalOpen}
            isMusicModalOpen={isMusicModalOpen}
            isMovieModalOpen={isMovieModalOpen}
            isTvShowModalOpen={isTvShowModalOpen}
            isGameModalOpen={isGameModalOpen}
            isEntertainmentModalOpen={isEntertainmentModalOpen}
            isImageModalOpen={isImageModalOpen}
            isPdfModalOpen={isPdfModalOpen}
            isVideoModalOpen={isVideoModalOpen}
            isAudioModalOpen={isAudioModalOpen}
            isFolderPickerOpen={isFolderPickerOpen}
            pendingImage={pendingImage}
            pendingImages={pendingImages}
            pendingPdf={pendingPdf}
            pendingVideo={pendingVideo}
            pendingAudio={pendingAudio}
            selectedItems={selectedItems}
            onClose={closeAddModal}
            onDismiss={handleAddModalDismiss}
            onCloseFolderPicker={() => setIsFolderPickerOpen(false)}
            onAddedToFolder={handleCancelEdition}
          />
        </View>
      </Sortable.PortalProvider>
    </View>
  );
}

type CellRendererProps = {
  style?: {
    left?: number;
    [key: string]: any;
  };
  children?: React.ReactNode;
  index?: number;
  [key: string]: any;
};

function BoardDeleteAnimatedCard({
  children,
  isExiting,
  isEntering,
}: {
  children: React.ReactNode;
  isExiting: boolean;
  isEntering: boolean;
}) {
  const animatedStyle = useAnimatedStyle(
    () => ({
      opacity: withTiming(isExiting ? 0 : 1, { duration: 360 }),
      transform: [{ scale: withTiming(isExiting ? 0.92 : 1, { duration: 360 }) }],
    }),
    [isExiting]
  );

  return (
    <Animated.View
      style={[styles.cardWrapper, animatedStyle]}
      entering={isEntering ? FadeInDown.duration(320) : undefined}
    >
      {children}
    </Animated.View>
  );
}

const CellRenderer = forwardRef<View, CellRendererProps>((props, ref) => {
  const { style, children, index, ...rest } = props;
  const { reportItemCol, animateReorder } = useContext(BoardGridContext);
  const isLeftColumn = !style?.left || style.left < 1;

  useEffect(() => {
    if (typeof index === 'number') {
      reportItemCol(index, isLeftColumn ? 0 : 1);
    }
  }, [index, isLeftColumn, reportItemCol]);

  return (
    <Animated.View
      ref={ref}
      {...rest}
      style={[style]}
      layout={animateReorder ? LinearTransition.duration(260) : undefined}
    >
      {children}
    </Animated.View>
  );
});

CellRenderer.displayName = 'CellRenderer';

function Centered({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: React.ReactNode;
}) {
  return (
    <View className="flex-1 items-center justify-center px-8">
      <Text className="font-sans-medium text-lg text-gray12">{title}</Text>
      <Text className="mt-2 text-center font-sans text-base text-gray7">{message}</Text>
      {children}
    </View>
  );
}

function keyExtractor(row: BoardRow): string {
  return row.id;
}

function getRowType(row: BoardRow): string {
  return isDateHeader(row) ? 'date-header' : 'card';
}

function overrideRowLayout(layout: { span?: number }, row: BoardRow): void {
  if (isDateHeader(row)) layout.span = 2;
}

const styles = StyleSheet.create({
  headerBlur: { zIndex: 0 },
  contentContainer: {
    paddingHorizontal: 4,
    paddingBottom: 200,
    flexGrow: 1,
  },
  cardWrapper: {
    width: '100%',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingBottom: 16,
  },
});

export default function BoardScreenTab() {
  return (
    <TabSlideTransition tab="board">
      <BoardScreen />
    </TabSlideTransition>
  );
}
