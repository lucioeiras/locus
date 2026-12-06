import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Image as ExpoImage } from 'expo-image';
import { useVideoPlayer, type VideoThumbnail } from 'expo-video';
import { Check, SquarePen, Type } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionFooter } from '@/components/ActionFooter';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { ModalSaveButton } from '@/components/ModalSaveButton';
import { ModalHeaderTitle } from '@/components/ModalHeaderTitle';
import { Button } from '@/components/Button';
import { TagsBox } from '@/components/TagsBox';
import { useNewRelatedCards } from '@/components/modals/useNewRelatedCards';

import { useLibraryData } from '@/hooks/useLibrary';
import type { PickedVideoAsset } from '@/lib/library/storage';
import type { VideoItem } from '@/lib/library/types';
import { isGibberishOrMachineId } from '@/lib/tags/autoTags';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

function getCleanVideoTitle(fileName?: string | null): string {
  if (!fileName) return '';
  const nameWithoutExt = fileName.replace(/\.[a-zA-Z0-9]{2,5}$/, '').trim();
  if (isGibberishOrMachineId(nameWithoutExt)) return '';
  return nameWithoutExt.replace(/[-_]+/g, ' ').trim();
}

type NewVideoModalProps = {
  visible: boolean;
  videoAsset: PickedVideoAsset | null;
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: VideoItem) => void;
};

function VideoAssetPreview({ uri }: { uri: string }) {
  useLocalization();
  const player = useVideoPlayer(uri);
  const { width: windowWidth } = useWindowDimensions();
  const [thumbnail, setThumbnail] = useState<VideoThumbnail | null>(null);
  const [aspectRatio, setAspectRatio] = useState(16 / 9);

  useEffect(() => {
    let active = true;
    let requested = false;
    const loadThumbnail = async () => {
      if (requested || player.status !== 'readyToPlay') return;
      requested = true;
      const videoSize = player.videoTrack?.size;
      if (videoSize && videoSize.width > 0 && videoSize.height > 0) {
        setAspectRatio(videoSize.width / videoSize.height);
      }
      try {
        const [frame] = await player.generateThumbnailsAsync(0);
        if (active && frame) {
          setThumbnail(frame);
          if (frame.width > 0 && frame.height > 0) setAspectRatio(frame.width / frame.height);
        }
      } catch (error) {
        console.warn('Failed to generate video preview:', error);
      }
    };
    void loadThumbnail();
    const subscription = player.addListener('statusChange', () => void loadThumbnail());
    return () => {
      active = false;
      subscription.remove();
    };
  }, [player]);

  const previewHeight = Math.min(160, Math.min(windowWidth * 0.4, 220) / aspectRatio);
  const previewWidth = previewHeight * aspectRatio;

  return (
    <View
      testID="video-asset-preview"
      className="overflow-hidden rounded-xl bg-gray3"
      style={{ width: previewWidth, height: previewHeight }}
    >
      {thumbnail ? (
        <ExpoImage source={thumbnail} contentFit="contain" style={StyleSheet.absoluteFill} />
      ) : (
        <View className="flex-1 items-center justify-center">
          <Text className="font-sans text-sm text-gray9">
            <LocalizedText>Loading preview…</LocalizedText>
          </Text>
        </View>
      )}
    </View>
  );
}

export function NewVideoModal({
  visible,
  videoAsset,
  onClose,
  onDismiss,
  onSaved,
}: NewVideoModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const [title, setTitle] = useState(() => getCleanVideoTitle(videoAsset?.fileName));
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const titleInputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);
  const [autoTags, setAutoTags] = useState<string[]>([]);
  const autoTagsRef = useRef<string[]>([]);

  const { addVideo, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const insets = useSafeAreaInsets();

  const {
    generate: generateSessionTags,
    status: tagStatus,
    rememberRemovedTag,
    filterRemoved,
    cancel: cancelTagGeneration,
  } = useAutoTagSession(visible, saving, JSON.stringify([title, note, videoAsset?.uri]));

  const existingTags = useMemo(
    () => (visible ? getTags().map((t) => t.tag) : []),
    [getTags, visible]
  );

  const updateAutoTags = useCallback(
    (newAutoTags: string[]) => {
      newAutoTags = filterRemoved(newAutoTags);
      if (!newAutoTags.length) return;
      const prevAutoTags = autoTagsRef.current;
      const combinedAutoTags = [...prevAutoTags];
      for (const t of newAutoTags) {
        if (!combinedAutoTags.includes(t)) {
          combinedAutoTags.push(t);
        }
      }
      if (combinedAutoTags.length === prevAutoTags.length) return;
      autoTagsRef.current = combinedAutoTags;
      setAutoTags(combinedAutoTags);

      setTags((prev) => {
        const manualTags = prev.filter((t) => !prevAutoTags.includes(t));
        const merged = [...manualTags];
        for (const t of combinedAutoTags) {
          if (!merged.includes(t)) {
            merged.push(t);
          }
        }
        return merged;
      });
    },
    [filterRemoved]
  );

  const clearAutoTags = useCallback(() => {
    if (autoTagsRef.current.length === 0) return;
    setTags((prev) => prev.filter((t) => !autoTagsRef.current.includes(t)));
    autoTagsRef.current = [];
    setAutoTags([]);
  }, []);

  useEffect(() => {
    if (!visible) return;

    const timer = setTimeout(() => {
      titleInputRef.current?.focus();
    }, 100);

    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;

    const cleanTitle = title.trim();
    const cleanNote = note.trim();
    const fallbackTitle = getCleanVideoTitle(videoAsset?.fileName);

    const textToAnalyze = cleanTitle || cleanNote || fallbackTitle;
    if (!textToAnalyze) {
      clearAutoTags();
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const auto = await generateSessionTags({
          title: cleanTitle || fallbackTitle,
          note: cleanNote,
          type: 'video',
          existingTags,
        });
        if (auto.length > 0) {
          updateAutoTags(auto);
        }
      } catch (e) {
        console.warn('Failed to generate video tags:', e);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [
    visible,
    title,
    note,
    videoAsset,
    existingTags,
    updateAutoTags,
    clearAutoTags,
    generateSessionTags,
  ]);

  const handleClose = () => {
    if (saving) return;
    cancelTagGeneration();
    setTitle('');
    setTags([]);
    setAutoTags([]);
    autoTagsRef.current = [];
    setTagInput('');
    setNote('');
    onClose();
  };

  const handleSave = async () => {
    if (!videoAsset || saving) return;

    cancelTagGeneration();
    setSaving(true);
    try {
      const finalTags = [...tags];
      const pending = tagInput.replace(/^#/, '').trim();
      if (pending && !finalTags.includes(pending)) {
        finalTags.push(pending);
      }
      const savedAutoTags = autoTagsRef.current.filter((t) => finalTags.includes(t));

      const item = await addVideo(videoAsset, {
        title: title.trim() || getCleanVideoTitle(videoAsset.fileName) || undefined,
        note: note.trim() || undefined,
        tags: finalTags.length > 0 ? finalTags : undefined,
        autoTags: savedAutoTags.length > 0 ? savedAutoTags : undefined,
      });

      setTitle('');
      setTags([]);
      setAutoTags([]);
      autoTagsRef.current = [];
      setTagInput('');
      setNote('');
      await saveRelatedItems(item);
      onSaved?.(item);
      onClose();
    } catch (e) {
      console.error('Failed to save video:', e);
      Alert.alert(translate('Error'), e instanceof Error ? e.message : 'Failed to save video');
    } finally {
      setSaving(false);
    }
  };

  if (!videoAsset && !visible) {
    return null;
  }

  const canSave = Boolean(videoAsset) && !saving;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={handleClose}
      onDismiss={onDismiss}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <View
          style={{
            paddingTop: Math.max(insets.top, 16),
          }}
          className="flex-1 w-full relative"
        >
          <ModalCloseButton onPress={handleClose} disabled={saving} />
          <ModalSaveButton>
            <Button
              size="small"
              accessibilityLabel={translate('Save video')}
              variant="primary"
              onPress={handleSave}
              disabled={!canSave}
              icon={
                saving ? (
                  <ActivityIndicator size={20} color={themeColors.gray1} />
                ) : (
                  <Check
                    size={20}
                    color={canSave ? themeColors.gray1 : themeColors.gray7}
                    strokeWidth={2}
                  />
                )
              }
            />
          </ModalSaveButton>
          <ModalHeaderTitle>
            <LocalizedText>Add a new video</LocalizedText>
          </ModalHeaderTitle>
          <ScrollView
            className="flex-1 w-full"
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <View className="flex-row px-8 py-8 pt-0 gap-8 items-center max-h-48">
              {videoAsset && (
                <View className="self-center overflow-hidden bg-gray3 border border-gray4">
                  <VideoAssetPreview uri={videoAsset.uri} />
                </View>
              )}
              <View className="flex-1 gap-3">
                <Text className="font-sans text-base text-gray9 leading-relaxed">
                  <LocalizedText>
                    Save videos from your gallery to your board with a title, tags and note.
                  </LocalizedText>
                </Text>
              </View>
            </View>

            {/* Title Input */}
            <View className="mx-6 mb-3 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4 py-3.5">
              <Type size={20} color={themeColors.gray10} />

              <TextInput
                ref={titleInputRef}
                value={title}
                onChangeText={setTitle}
                placeholder={translate('Add a title to this video')}
                placeholderTextColor={themeColors.gray7}
                returnKeyType="next"
                onSubmitEditing={() => {
                  tagsInputRef.current?.focus();
                }}
                className="w-full font-sans text-lg text-gray13 leading-tight"
                style={styles.borderlessInput}
                underlineColorAndroid="transparent"
              />
            </View>

            {/* Tags section */}
            <TagsBox
              generationStatus={tagStatus}
              containerClassName="py-5 px-6 gap-3"
              filled
              tags={tags}
              autoTags={autoTags}
              onTagsChange={setTags}
              onAutoTagsChange={setAutoTags}
              tagInput={tagInput}
              onTagInputChange={setTagInput}
              inputRef={tagsInputRef}
              onSubmitEditing={() => {
                noteInputRef.current?.focus();
              }}
              onRemoveTag={(removed) => {
                rememberRemovedTag(removed);
                autoTagsRef.current = autoTagsRef.current.filter((t) => t !== removed);
              }}
            />

            {/* Notes section */}
            <View className="flex-1 py-5 px-6 gap-3">
              <View className="flex-row items-center gap-2 px-2">
                <SquarePen size={14} color={themeColors.gray11} strokeWidth={2} />
                <Text className="font-sans-semibold text-sm tracking-wider uppercase text-gray11">
                  <LocalizedText>Note</LocalizedText>
                </Text>
              </View>

              <Pressable
                onPress={() => noteInputRef.current?.focus()}
                className="w-full rounded-2xl bg-gray3 px-4 py-3"
              >
                <TextInput
                  ref={noteInputRef}
                  value={note}
                  onChangeText={setNote}
                  placeholder={translate('Add a text note to this video...')}
                  placeholderTextColor={themeColors.gray7}
                  multiline
                  textAlignVertical="top"
                  className="w-full font-sans text-base text-gray12 leading-relaxed min-h-[96px]"
                  style={styles.borderlessInput}
                  underlineColorAndroid="transparent"
                />
              </Pressable>
            </View>
            {relatedSection}
          </ScrollView>
          {relatedPicker}

          {/* Action buttons at the bottom */}
          <ActionFooter buttonSize="small" bottomInset={insets.bottom} overlay>
            {relatedAction}
          </ActionFooter>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (themeColors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      width: '100%',
      backgroundColor: themeColors.gray2,
    },
    scrollContent: {
      flexGrow: 1,
      paddingTop: 64,
      paddingBottom: 160,
    },
    borderlessInput: {
      borderWidth: 0,
      backgroundColor: 'transparent',
    },
  });
