import { useAppTheme } from '@/lib/theme';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft } from '@keyline-icons/react-native/icons/arrow-left';
import { Bin2 } from '@keyline-icons/react-native/icons/bin-2';
import { ChevronRight } from '@keyline-icons/react-native/icons/chevron-right';
import { Cloud } from '@keyline-icons/react-native/icons/cloud';
import { FolderPlus } from '@keyline-icons/react-native/icons/folder-plus';
import { Smartphone } from '@keyline-icons/react-native/icons/smartphone';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLibraryData } from '@/hooks/useLibrary';
import type { LibrarySource, SavedFolder } from '@/lib/library/storage';
import { Button } from '@/components/Button';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

export default function FolderSelectScreen() {
  const { colors: themeColors } = useAppTheme();
  useLocalization();
  const { switchSpace } = useLocalSearchParams<{ switchSpace?: string }>();
  const isSwitchingSpace = switchSpace === '1';
  const {
    source,
    selectFolder,
    pickAndOpenFolder,
    recentFolders,
    removeRecentFolder,
    isInitialized,
    shouldAutoOpenBoard,
    consumeAutoOpen,
  } = useLibraryData();

  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (isInitialized && shouldAutoOpenBoard) {
      consumeAutoOpen();
      router.replace('/board');
    }
  }, [isInitialized, shouldAutoOpenBoard, consumeAutoOpen]);

  if (!isInitialized || shouldAutoOpenBoard) {
    return (
      <View className="flex-1 bg-gray2 items-center justify-center">
        <ActivityIndicator color={themeColors.gray7} />
      </View>
    );
  }

  const returnToBoard = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/board');
    }
  };

  const openBoard = () => {
    if (isSwitchingSpace) {
      returnToBoard();
    } else {
      router.push('/board');
    }
  };

  const handlePickFolder = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const selected = await pickAndOpenFolder();
      if (selected) {
        openBoard();
      }
    } catch (e) {
      Alert.alert(translate('Error opening folder'), e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(false);
    }
  };

  const handleSelectFolder = async (targetSource: LibrarySource) => {
    if (opening) return;
    setOpening(true);
    try {
      await selectFolder(targetSource);
      openBoard();
    } catch (e) {
      Alert.alert(translate('Error opening folder'), e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(false);
    }
  };

  const handleRemoveFolder = (folder: SavedFolder) => {
    Alert.alert(
      translate('Remove folder'),
      `Remove "${folder.name}" from recent folders? Your actual files will not be deleted.`,
      [
        { text: translate('Cancel'), style: 'cancel' },
        {
          text: translate('Remove'),
          style: 'destructive',
          onPress: () => removeRecentFolder(folder.id),
        },
      ]
    );
  };

  const isCurrentSource = (target: LibrarySource) => {
    if (target.kind === 'local' && source.kind === 'local') return true;
    if (target.kind === 'folder' && source.kind === 'folder' && target.uri === source.uri)
      return true;
    return false;
  };

  return (
    <SafeAreaView className="flex-1 bg-gray2" edges={['top', 'left', 'right']}>
      {isSwitchingSpace && (
        <View className="self-start px-4 pt-2">
          <Button
            testID="space-picker-back-to-board"
            accessibilityLabel={translate('Back to board')}
            size="small"
            icon={<ArrowLeft size={20} />}
            onPress={returnToBoard}
            disabled={opening}
          />
        </View>
      )}
      <ScrollView
        contentContainerClassName="grow items-center justify-center p-8"
        showsVerticalScrollIndicator={false}
      >
        <Text className="font-sans-medium text-4xl text-gray13 text-center">
          {isSwitchingSpace ? (
            <LocalizedText>Switch space</LocalizedText>
          ) : (
            <>
              <LocalizedText>Welcome to</LocalizedText>{' '}
              <Text className="font-serif-italic text-4xl text-blue2 text-center">
                {' '}
                <LocalizedText>Locus</LocalizedText>
              </Text>
            </>
          )}
        </Text>
        <Text className="font-sans text-lg text-gray10 mt-3 text-center">
          <LocalizedText>Open your space folder or create a new one.</LocalizedText>
        </Text>
        <Text className="font-sans text-base text-gray9 mt-3 text-center max-w-80">
          <LocalizedText>
            Locus is offline-first and believes files should remain under your control.
          </LocalizedText>
        </Text>

        <Pressable
          onPress={handlePickFolder}
          disabled={opening}
          className="w-full max-w-80 py-3 flex-row items-center justify-center gap-2 bg-gray13 rounded-full mt-8"
        >
          {opening ? (
            <ActivityIndicator size={20} color={themeColors.gray1} />
          ) : (
            <FolderPlus size={20} color={themeColors.gray1} />
          )}
          <Text className="font-sans-semibold text-lg text-gray2">
            <LocalizedText>Select a folder</LocalizedText>
          </Text>
        </Pressable>

        {/* Section: Saved / Recent Folders */}
        <View className="mt-12 w-full">
          <Text className="font-sans-semibold text-xs uppercase tracking-wider text-gray7 mb-3 px-1">
            <LocalizedText>Libraries & Recents</LocalizedText>
          </Text>

          <View className="gap-2.5">
            {recentFolders.map((item) => {
              const isLocal = item.source.kind === 'local';
              const isActive = isCurrentSource(item.source);

              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleSelectFolder(item.source)}
                  disabled={opening}
                  className="flex-row items-center justify-between rounded-full border border-gray4/80 bg-gray3/90 p-4 active:bg-zinc-850"
                >
                  <View className="flex-1 flex-row items-center gap-3.5 mr-2">
                    <View className="h-11 w-11 items-center justify-center rounded-xl bg-gray4/70">
                      {isLocal ? (
                        <Smartphone size={22} color={themeColors.gray9} strokeWidth={2} />
                      ) : (
                        <Cloud size={22} color={themeColors.gray9} strokeWidth={2} />
                      )}
                    </View>

                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text
                          className="font-sans-semibold text-base text-gray12"
                          numberOfLines={1}
                        >
                          {item.name}
                        </Text>
                        {isActive && (
                          <View className="rounded-full bg-gray4 px-2 py-0.5">
                            <Text className="font-sans-medium text-[10px] text-gray10">
                              <LocalizedText>Last opened</LocalizedText>
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text className="mt-0.5 font-sans text-xs text-gray9">
                        {isLocal ? 'This Device • Library' : 'iCloud Drive / Files'}
                      </Text>
                    </View>
                  </View>

                  <View className="flex-row items-center gap-2">
                    {!isLocal && (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          handleRemoveFolder(item);
                        }}
                        hitSlop={10}
                        className="p-2 rounded-lg active:opacity-60"
                        accessibilityLabel={translate('Remove from recent folders')}
                      >
                        <Bin2 size={18} color={themeColors.gray7} />
                      </Pressable>
                    )}
                    <ChevronRight size={18} color={themeColors.gray7} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
