import { useAppTheme } from '@/lib/theme';
import { router, useFocusEffect } from 'expo-router';
import { Plus } from '@keyline-icons/react-native/icons/plus';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import {
  clearOverlayIfCurrent,
  useFloatingTabOverlay,
  useTabBarTop,
} from '@/components/menus/FloatingTabOverlay';
import { NewFolderModal } from '@/components/modals/NewFolderModal';
import { FolderTile } from '@/components/organize/FolderTile';
import { FoldersEmptyState } from '@/components/organize/FoldersEmptyState';
import { useLibraryData, useLibrarySearchActions } from '@/hooks/useLibrary';
import { getTagGroups } from '@/lib/library/organize';
import { getLibraryFolders, getSourceId, saveLibraryFolders } from '@/lib/library/storage';
import { translate, useLocalization } from '@/lib/i18n';
import { TabSlideTransition } from '@/components/effects/TabSlideTransition';

function OrganizeScreen() {
  const { colors: themeColors } = useAppTheme();
  useLocalization();
  const { source, state, updateItems } = useLibraryData();
  const { setSearchQuery, clearSearchTag } = useLibrarySearchActions();
  const [saved, setSaved] = useState<{
    source: string;
    names: string[];
  } | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const setFloatingTabOverlay = useFloatingTabOverlay();
  const tabBarTop = useTabBarTop();
  const items = useMemo(() => (state.status === 'ready' ? state.result.items : []), [state]);
  const tagGroups = useMemo(() => getTagGroups(items), [items]);
  const itemsByTag = useMemo(
    () => new Map(tagGroups.map((group) => [group.tag, group.items])),
    [tagGroups]
  );
  const sourceId = getSourceId(source);
  const isFolderListLoaded = saved?.source === sourceId;
  const folderNames = isFolderListLoaded ? saved.names : [];

  useFocusEffect(
    useCallback(() => {
      const overlay = (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: tabBarTop + 15,
            alignItems: 'center',
          }}
        >
          <Button
            accessibilityLabel={translate('Create folder')}
            variant="secondary"
            icon={<Plus size={20} color={themeColors.gray13} strokeWidth={2} />}
            text={translate('New Folder')}
            disabled={saved?.source !== sourceId}
            onPress={() => setIsCreateOpen(true)}
          />
        </View>
      );
      setFloatingTabOverlay(overlay);

      return () => setFloatingTabOverlay((current) => clearOverlayIfCurrent(current, overlay));
    }, [tabBarTop, saved?.source, setFloatingTabOverlay, sourceId, themeColors.gray13])
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getLibraryFolders(source)
        .then((names) => {
          if (!active) return;
          setSaved({ source: sourceId, names });
        })
        .catch(() => {
          if (active) {
            setSaved({ source: sourceId, names: [] });
            Alert.alert(translate('Could not load folders'), translate('Please try again.'));
          }
        });
      return () => {
        active = false;
      };
    }, [source, sourceId])
  );

  const openFolder = (kind: 'tag', key: string) => {
    setSearchQuery('');
    clearSearchTag();
    router.navigate({
      pathname: '/board',
      params: { folderKind: kind, folderKey: key },
    });
  };

  const createFolder = async (name: string): Promise<boolean> => {
    if (saved?.source !== sourceId) return false;
    if (folderNames.some((existing) => existing.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      Alert.alert(translate('Folder already exists'), translate('Choose a different name.'));
      return false;
    }

    const next = [...folderNames, name];
    try {
      await saveLibraryFolders(source, next);
      setSaved({ source: sourceId, names: next });
      return true;
    } catch {
      Alert.alert(translate('Could not create folder'), translate('Please try again.'));
      return false;
    }
  };

  const confirmDeleteFolder = (name: string) => {
    Alert.alert(translate('Delete folder?'), `“${name}” will be removed from your folders.`, [
      { text: translate('Cancel'), style: 'cancel' },
      {
        text: translate('Delete'),
        style: 'destructive',
        onPress: async () => {
          if (saved?.source !== sourceId) return;
          const next = folderNames.filter((folderName) => folderName !== name);
          try {
            const taggedItems = items.filter((item) =>
              item.tags?.some((tag) => tag.trim() === name)
            );
            await saveLibraryFolders(source, next);
            setSaved({ source: sourceId, names: next });

            const updates = taggedItems.map((item) => ({
              itemId: item.id,
              updates: { tags: item.tags?.filter((tag) => tag.trim() !== name) ?? [] },
            }));
            void updateItems(updates).catch((error: unknown) => {
              Alert.alert(
                translate('Could not remove folder from all cards'),
                error instanceof Error ? error.message : 'Please try again.'
              );
            });
          } catch {
            Alert.alert(translate('Could not delete folder'), translate('Please try again.'));
          }
        },
      },
    ]);
  };

  if (state.status === 'loading')
    return (
      <View className="flex-1 justify-center bg-gray2">
        <ActivityIndicator color={themeColors.gray9} />
      </View>
    );
  if (state.status === 'error')
    return (
      <View className="flex-1 justify-center bg-gray2 p-6">
        <Text className="text-center text-gray13">{state.error}</Text>
      </View>
    );

  return (
    <SafeAreaView className="flex-1 bg-gray2" edges={['top', 'left', 'right']}>
      {isFolderListLoaded && folderNames.length === 0 ? (
        <FoldersEmptyState />
      ) : (
        <ScrollView
          contentContainerClassName="px-6 pb-32 pt-8"
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row flex-wrap">
            {folderNames.map((name) => (
              <FolderTile
                key={`tag:${name}`}
                title={name}
                items={itemsByTag.get(name) ?? []}
                onPress={() => openFolder('tag', name)}
                onLongPress={() => confirmDeleteFolder(name)}
              />
            ))}
          </View>
        </ScrollView>
      )}

      <NewFolderModal
        visible={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreate={createFolder}
      />
    </SafeAreaView>
  );
}

export default function OrganizeScreenTab() {
  return (
    <TabSlideTransition tab="folders">
      <OrganizeScreen />
    </TabSlideTransition>
  );
}
