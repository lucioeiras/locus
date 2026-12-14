import { useAppTheme } from '@/lib/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { ArrowLeft } from '@keyline-icons/react-native/icons/arrow-left';
import { ArrowLeftRight } from '@keyline-icons/react-native/icons/arrow-left-right';
import { Bin2 } from '@keyline-icons/react-native/icons/bin-2';
import { Circle } from '@keyline-icons/react-native/icons/circle';
import { CircleX } from '@keyline-icons/react-native/icons/circle-x';
import { Cpu } from '@keyline-icons/react-native/icons/cpu';
import { Download } from '@keyline-icons/react-native/icons/download';
import { FolderOpen } from '@keyline-icons/react-native/icons/folder-open';
import { Language as Languages } from '@keyline-icons/react-native/icons/language';
import { Mic } from '@keyline-icons/react-native/icons/mic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurTargetView } from 'expo-blur';
import { ScreenHeader, SCREEN_HEADER_HEIGHT } from '@/components/ScreenHeader';

import { AppearanceSettings } from '@/components/AppearanceSettings';
import { TagAISettings } from '@/components/TagAISettings';
import { ReviewCardsSettings } from '@/components/ReviewCardsSettings';
import { Button } from '@/components/Button';
import { LinkOpeningSettings } from '@/components/LinkOpeningSettings';
import { LocalizedText } from '@/components/LocalizedText';
import { useLibraryData } from '@/hooks/useLibrary';
import { localLlamaEngine } from '@/lib/ai/localLlamaEngine';
import type { TagAISettings as AISettings } from '@/lib/ai/tagSettings';
import { useLocalAI } from '@/lib/ai/useLocalAI';
import { useWhisperModel } from '@/lib/ai/useWhisperModel';
import { useLocalization } from '@/lib/i18n';
import { languageOptions } from '@/lib/i18n/catalog';
import type { ArchiveRetentionDays } from '@/lib/library/archive';
import { ARCHIVE_RETENTION_OPTIONS, ARCHIVE_RETENTION_STORAGE_KEY } from '@/lib/library/archive';

export default function SettingsScreen() {
  const { colors: themeColors } = useAppTheme();
  const { preference, setPreference, t } = useLocalization();
  const insets = useSafeAreaInsets();
  const blurTargetRef = useRef<View>(null);
  const { currentFolderName, pickAndOpenFolder, refresh } = useLibraryData();
  const [openingFolder, setOpeningFolder] = useState(false);
  const [archiveRetention, setArchiveRetention] = useState<ArchiveRetentionDays>(0);
  useEffect(() => {
    AsyncStorage.getItem(ARCHIVE_RETENTION_STORAGE_KEY)
      .then((value) => {
        const days = Number(value);
        if (ARCHIVE_RETENTION_OPTIONS.includes(days as ArchiveRetentionDays)) {
          setArchiveRetention(days as ArchiveRetentionDays);
        }
      })
      .catch(() => {});
  }, []);
  const changeArchiveRetention = async (days: ArchiveRetentionDays) => {
    try {
      await AsyncStorage.setItem(ARCHIVE_RETENTION_STORAGE_KEY, String(days));
      setArchiveRetention(days);
      await refresh();
    } catch (error) {
      Alert.alert(
        t('Error'),
        error instanceof Error ? error.message : t('Could not save archived card retention')
      );
    }
  };
  const {
    modelConfig,
    isDownloaded,
    isDownloading,
    progress,
    bytesWritten,
    totalBytes,
    error,
    downloadModel,
    cancelDownload,
    deleteModel,
  } = useLocalAI();
  const whisper = useWhisperModel();
  const [aiMode, setAIMode] = useState<AISettings['mode'] | null>(null);
  const cancelWhisperDownload = whisper.cancelDownload;
  const handleAIModeChange = useCallback(
    (mode: AISettings['mode']) => {
      setAIMode(mode);
      if (mode === 'off') {
        cancelDownload();
        cancelWhisperDownload();
        void localLlamaEngine.releaseContext();
      }
    },
    [cancelDownload, cancelWhisperDownload]
  );

  const percentage = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const formattedWrittenMb = (bytesWritten / (1024 * 1024)).toFixed(1);
  const formattedTotalMb = (totalBytes / (1024 * 1024)).toFixed(1);
  const whisperPercentage = Math.round(Math.max(0, Math.min(1, whisper.progress)) * 100);
  const whisperWrittenMb = (whisper.bytesWritten / (1024 * 1024)).toFixed(1);
  const whisperTotalMb = (whisper.totalBytes / (1024 * 1024)).toFixed(1);

  const handleChangeFolder = async () => {
    if (openingFolder) return;
    setOpeningFolder(true);
    try {
      if (await pickAndOpenFolder()) {
        router.replace('/board');
      }
    } finally {
      setOpeningFolder(false);
    }
  };

  const handleConfirmDelete = () => {
    Alert.alert(
      t('Remove AI model'),
      t(
        'Remove the local model from this device? You can download it again whenever you need AI tags.'
      ),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Remove'),
          style: 'destructive',
          onPress: () => void deleteModel(),
        },
      ]
    );
  };

  const handleConfirmDeleteWhisper = () => {
    Alert.alert(t('Remove transcription model'), t('Remove Whisper from this device?'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Remove'),
        style: 'destructive',
        onPress: () => void whisper.deleteModel(),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-gray2">
      <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
        <ScrollView
          className="flex-1"
          contentContainerClassName="pb-40"
          contentContainerStyle={{ paddingTop: insets.top + SCREEN_HEADER_HEIGHT + 8 }}
          showsVerticalScrollIndicator={false}
        >
          <View className="gap-4 px-8 py-6">
            <View className="flex-row items-center gap-2">
              <Circle size={16} color={themeColors.gray11} />
              <Text className="font-sans-semibold text-sm uppercase tracking-wider text-gray11">
                <LocalizedText>Current space</LocalizedText>
              </Text>
            </View>
            <Text className="font-sans text-base leading-relaxed text-gray9">
              <LocalizedText>
                Cards, tags and local files in this space are kept together in one folder.
              </LocalizedText>
            </Text>
            <Pressable
              onPress={handleChangeFolder}
              disabled={openingFolder}
              accessibilityRole="button"
              accessibilityLabel={t('Change space folder. Current space: %{name}', {
                name: currentFolderName,
              })}
              accessibilityState={{
                disabled: openingFolder,
                busy: openingFolder,
              }}
              className="min-h-14 flex-row items-center gap-4 py-2 active:opacity-70"
            >
              <FolderOpen size={20} color={themeColors.gray10} />
              <View className="flex-1">
                <Text className="font-sans text-xs text-gray7">
                  <LocalizedText>Folder</LocalizedText>
                </Text>
                <Text className="font-sans text-xl leading-tight text-gray13" numberOfLines={2}>
                  {currentFolderName}
                </Text>
              </View>
              {openingFolder ? (
                <ActivityIndicator size="small" color={themeColors.gray7} />
              ) : (
                <ArrowLeftRight size={20} color={themeColors.gray9} />
              )}
            </Pressable>
          </View>

          <AppearanceSettings />
          <LinkOpeningSettings />
          <TagAISettings
            onModeChange={handleAIModeChange}
            localModelControls={
              <>
                <View className="gap-4 pt-2">
                  <Text className="font-sans text-base leading-relaxed text-gray9">
                    <LocalizedText>
                      Generate tags for notes and links with a model that runs on your device. After
                      download, it works offline.
                    </LocalizedText>
                  </Text>
                  <View className="flex-row items-center gap-3 py-2">
                    <Button
                      accessibilityLabel={
                        isDownloading
                          ? 'Cancel model download'
                          : isDownloaded
                            ? 'Remove downloaded AI model'
                            : 'Download AI model'
                      }
                      icon={
                        isDownloading ? (
                          <CircleX size={20} color={themeColors.gray11} />
                        ) : isDownloaded ? (
                          <Bin2 size={20} color={themeColors.red1} />
                        ) : (
                          <Download size={20} color={themeColors.blue2} strokeWidth={2} />
                        )
                      }
                      onPress={
                        isDownloading
                          ? cancelDownload
                          : isDownloaded
                            ? handleConfirmDelete
                            : downloadModel
                      }
                      size="small"
                      variant="secondary"
                      contentColor={
                        isDownloaded
                          ? themeColors.red1
                          : isDownloading
                            ? themeColors.gray11
                            : themeColors.blue2
                      }
                    />
                    <View className="min-w-0 flex-1">
                      <Text
                        className="font-sans text-lg leading-tight text-gray13"
                        numberOfLines={2}
                      >
                        {modelConfig.displayName}
                      </Text>
                      <Text className="mt-1 font-sans text-sm text-gray7">
                        {modelConfig.sizeFormatted} <LocalizedText>download</LocalizedText>
                      </Text>
                    </View>
                  </View>
                </View>

                <View className="pb-2 mt-4">
                  {isDownloading && (
                    <View className="gap-4">
                      <View className="flex-row items-center justify-between">
                        <View className="flex-row items-center gap-3">
                          <ActivityIndicator size="small" color="#3B82F6" />
                          <Text className="font-sans-semibold text-sm text-gray11">
                            <LocalizedText>Downloading model</LocalizedText>
                          </Text>
                        </View>
                        <Text className="font-sans-semibold text-sm text-blue2">
                          {percentage}
                          <LocalizedText>%</LocalizedText>
                        </Text>
                      </View>
                      <View className="h-1.5 overflow-hidden rounded-full bg-gray4">
                        <View className="h-full bg-blue-500" style={{ width: `${percentage}%` }} />
                      </View>
                      <Text className="font-sans text-xs text-gray7">
                        {formattedWrittenMb} <LocalizedText>/ </LocalizedText>
                        {formattedTotalMb} <LocalizedText>MB</LocalizedText>
                      </Text>
                    </View>
                  )}
                  {error && <Text className="mt-4 font-sans text-sm text-red1">{error}</Text>}
                </View>
              </>
            }
          />

          {aiMode && (
            <ReviewCardsSettings
              mode={aiMode}
              localReady={isDownloaded && localLlamaEngine.isAvailable()}
            />
          )}

          <View className="gap-4 px-8 py-6">
            <View className="flex-row items-center gap-2">
              <Bin2 size={16} color={themeColors.gray11} />
              <Text className="font-sans-semibold text-sm uppercase tracking-wider text-gray11">
                <LocalizedText>Archived cards</LocalizedText>
              </Text>
            </View>
            <Text className="font-sans text-base leading-relaxed text-gray9">
              <LocalizedText>Choose when archived cards are automatically deleted.</LocalizedText>
            </Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={t('Archived card retention')}
              className="gap-1"
            >
              {ARCHIVE_RETENTION_OPTIONS.map((days) => {
                const label = days === 0 ? 'Never' : '%{count} days';
                const translated = days === 0 ? t(label) : t(label, { count: days });
                return (
                  <Pressable
                    key={days}
                    onPress={() => void changeArchiveRetention(days)}
                    accessibilityRole="radio"
                    accessibilityLabel={translated}
                    accessibilityState={{ checked: archiveRetention === days }}
                    className="min-h-12 flex-row items-center gap-3 py-2 active:opacity-70"
                  >
                    <View
                      className={`h-5 w-5 items-center justify-center rounded-full border ${archiveRetention === days ? 'border-blue-400' : 'border-gray6'}`}
                    >
                      {archiveRetention === days && (
                        <View className="h-2.5 w-2.5 rounded-full bg-blue-400" />
                      )}
                    </View>
                    <Text className="font-sans text-base text-gray13">{translated}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View className="gap-4 px-8 py-6">
            <View className="flex-row items-center gap-2">
              <Languages size={16} color={themeColors.gray11} />
              <Text className="font-sans-semibold text-sm uppercase tracking-wider text-gray11">
                <LocalizedText>Language</LocalizedText>
              </Text>
            </View>
            <Text className="font-sans text-base leading-relaxed text-gray9">
              <LocalizedText>Choose the language used by Locus.</LocalizedText>
            </Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={t('Select app language')}
              className="gap-1"
            >
              {languageOptions.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() => void setPreference(option.value)}
                  accessibilityRole="radio"
                  accessibilityLabel={t(option.label)}
                  accessibilityState={{ checked: preference === option.value }}
                  className="min-h-12 flex-row items-center gap-3 py-2 active:opacity-70"
                >
                  <View
                    className={`h-5 w-5 items-center justify-center rounded-full border ${preference === option.value ? 'border-blue-400' : 'border-gray6'}`}
                  >
                    {preference === option.value && (
                      <View className="h-2.5 w-2.5 rounded-full bg-blue-400" />
                    )}
                  </View>
                  <Text className="font-sans text-base text-gray13">{t(option.label)}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {aiMode !== null && aiMode !== 'off' && (
            <>
              <View className="gap-4 px-8 pt-6">
                <View className="flex-row items-center gap-2">
                  <Mic size={16} color={themeColors.gray11} />
                  <Text className="font-sans-semibold text-sm uppercase tracking-wider text-gray11">
                    <LocalizedText>AI Model for Audio</LocalizedText>
                  </Text>
                </View>
                <Text className="font-sans text-base leading-relaxed text-gray9">
                  <LocalizedText>
                    Transcribe recorded audios on this device. The model works offline after
                    download.
                  </LocalizedText>
                </Text>
                <View className="flex-row items-center gap-3 py-2">
                  <Cpu size={20} color={themeColors.gray10} />
                  <View className="min-w-0 flex-1">
                    <Text className="font-sans text-lg leading-tight text-gray13" numberOfLines={2}>
                      {whisper.modelConfig.displayName}
                    </Text>
                    <Text className="mt-1 font-sans text-sm text-gray7">
                      {whisper.modelConfig.sizeFormatted} <LocalizedText>download</LocalizedText>
                    </Text>
                  </View>
                  <Button
                    accessibilityLabel={
                      whisper.isDownloading
                        ? 'Cancel transcription model download'
                        : whisper.isDownloaded
                          ? 'Remove downloaded transcription model'
                          : 'Download transcription model'
                    }
                    icon={
                      whisper.isDownloading ? (
                        <CircleX size={20} color={themeColors.gray11} />
                      ) : whisper.isDownloaded ? (
                        <Bin2 size={20} color={themeColors.red1} />
                      ) : (
                        <Download size={20} color={themeColors.blue2} strokeWidth={2} />
                      )
                    }
                    onPress={
                      whisper.isDownloading
                        ? whisper.cancelDownload
                        : whisper.isDownloaded
                          ? handleConfirmDeleteWhisper
                          : whisper.downloadModel
                    }
                    size="small"
                    variant="secondary"
                    contentColor={
                      whisper.isDownloaded
                        ? themeColors.red1
                        : whisper.isDownloading
                          ? themeColors.gray11
                          : themeColors.blue2
                    }
                  />
                </View>
              </View>
              <View className="px-8 pb-6 mt-4">
                {whisper.isDownloading && (
                  <View className="gap-4">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-row items-center gap-3">
                        <ActivityIndicator size="small" color="#3B82F6" />
                        <Text className="font-sans-semibold text-sm text-gray11">
                          <LocalizedText>Downloading model</LocalizedText>
                        </Text>
                      </View>
                      <Text className="font-sans-semibold text-sm text-blue2">
                        {whisperPercentage}
                        <LocalizedText>%</LocalizedText>
                      </Text>
                    </View>
                    <View className="h-1.5 overflow-hidden rounded-full bg-gray4">
                      <View
                        className="h-full bg-blue-500"
                        style={{ width: `${whisperPercentage}%` }}
                      />
                    </View>
                    <Text className="font-sans text-xs text-gray7">
                      {whisperWrittenMb} <LocalizedText>/ </LocalizedText>
                      {whisperTotalMb} <LocalizedText>MB</LocalizedText>
                    </Text>
                  </View>
                )}
                {whisper.error && (
                  <Text className="mt-4 font-sans text-sm text-red1">{whisper.error}</Text>
                )}
              </View>
            </>
          )}
        </ScrollView>
      </BlurTargetView>
      <ScreenHeader
        top={insets.top}
        blurTarget={blurTargetRef}
        title={t('Settings')}
        left={
          <Button
            accessibilityLabel={t('Back to profile')}
            size="small"
            icon={<ArrowLeft size={20} color={themeColors.gray13} />}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))}
          />
        }
      />
    </View>
  );
}
