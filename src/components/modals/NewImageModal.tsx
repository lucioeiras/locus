import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Image as ExpoImage } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Check } from '@keyline-icons/react-native/icons/check';
import { ImagePlus } from '@keyline-icons/react-native/icons/image-plus';
import { SquarePen } from '@keyline-icons/react-native/icons/square-pen';
import { Type } from '@keyline-icons/react-native/icons/type';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionFooter } from '@/components/ActionFooter';
import { Button } from '@/components/Button';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { ModalSaveButton } from '@/components/ModalSaveButton';
import { ModalHeaderTitle } from '@/components/ModalHeaderTitle';
import { TagsBox } from '@/components/TagsBox';
import { useNewRelatedCards } from '@/components/modals/useNewRelatedCards';

import { LocalizedText } from '@/components/LocalizedText';
import { useLibraryData } from '@/hooks/useLibrary';
import { translate, useLocalization } from '@/lib/i18n';
import type { PickedImageAsset } from '@/lib/library/storage';
import type { ImageItem } from '@/lib/library/types';
import { isGibberishOrMachineId } from '@/lib/tags/autoTags';

function getCleanImageTitle(fileName?: string | null): string {
  if (!fileName) return '';
  const nameWithoutExt = fileName.replace(/\.[a-zA-Z0-9]{2,5}$/, '').trim();
  if (isGibberishOrMachineId(nameWithoutExt)) return '';
  return nameWithoutExt.replace(/[-_]+/g, ' ').trim();
}

const MAX_IMAGE_SELECTION = 10;

type NewImageModalProps = {
  visible: boolean;
  shareProgress?: string;
  imageAsset: PickedImageAsset | null;
  imageAssets?: PickedImageAsset[];
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: ImageItem) => void;
};

export function NewImageModal({
  visible,
  shareProgress,
  imageAsset,
  imageAssets,
  onClose,
  onDismiss,
  onSaved,
}: NewImageModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [showSaveChoice, setShowSaveChoice] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<number>(4 / 3);
  const [editedSelection, setEditedSelection] = useState<{
    selectionKey: string;
    assets: PickedImageAsset[];
  } | null>(null);

  const titleInputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);
  const [autoTags, setAutoTags] = useState<string[]>([]);
  const autoTagsRef = useRef<string[]>([]);

  const { addImage, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const incomingAssets = useMemo(
    () =>
      imageAssets?.length
        ? imageAssets.slice(0, MAX_IMAGE_SELECTION)
        : imageAsset
          ? [imageAsset]
          : [],
    [imageAssets, imageAsset]
  );
  const selectionKey = incomingAssets.map((asset) => asset.assetId || asset.uri).join('\u0000');
  const selectedAssets = useMemo(
    () =>
      editedSelection?.selectionKey === selectionKey ? editedSelection.assets : incomingAssets,
    [editedSelection, selectionKey, incomingAssets]
  );
  const primaryAsset = selectedAssets[0];
  const insets = useSafeAreaInsets();

  const {
    generate: generateSessionTags,
    status: tagStatus,
    rememberRemovedTag,
    filterRemoved,
    cancel: cancelTagGeneration,
  } = useAutoTagSession(
    visible,
    saving,
    JSON.stringify([title, note, selectedAssets.map((asset) => asset.uri)])
  );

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
    const fallbackTitle = getCleanImageTitle(primaryAsset?.fileName);

    const textToAnalyze = cleanTitle || cleanNote || fallbackTitle;
    if (!textToAnalyze && (selectedAssets.length === 0 || Platform.OS === 'web')) {
      clearAutoTags();
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const auto = await generateSessionTags({
          title: cleanTitle || fallbackTitle,
          note: cleanNote,
          type: 'image',
          images: selectedAssets.map((asset) => ({ uri: asset.uri })),
          existingTags,
        });
        if (auto.length > 0) {
          updateAutoTags(auto);
        }
      } catch (e) {
        console.warn('Failed to generate image tags:', e);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [
    visible,
    title,
    note,
    primaryAsset,
    selectedAssets,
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
    setEditedSelection(null);
    onClose();
  };

  const handleEditSelection = async () => {
    if (saving) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 10,
        quality: 1,
      });
      if (result.canceled || !result.assets?.length) return;
      setEditedSelection({
        selectionKey,
        assets: result.assets.slice(0, MAX_IMAGE_SELECTION).map((asset) => ({
          uri: asset.uri,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          assetId: asset.assetId,
        })),
      });
      setAspectRatio(4 / 3);
    } catch (error) {
      Alert.alert(
        translate('Error'),
        error instanceof Error ? error.message : 'Failed to open image picker'
      );
    }
  };

  const handleAddImages = async () => {
    const remainingSlots = MAX_IMAGE_SELECTION - selectedAssets.length;
    if (remainingSlots <= 0 || saving) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: remainingSlots,
        quality: 1,
      });
      if (result.canceled || !result.assets?.length) return;

      setEditedSelection((current) => {
        const existing = current?.selectionKey === selectionKey ? current.assets : selectedAssets;
        const identities = new Set(existing.map((asset) => asset.assetId || asset.uri));
        const additions = result.assets
          .map((asset) => ({
            uri: asset.uri,
            fileName: asset.fileName,
            mimeType: asset.mimeType,
            assetId: asset.assetId,
          }))
          .filter((asset) => {
            const identity = asset.assetId || asset.uri;
            if (identities.has(identity)) return false;
            identities.add(identity);
            return true;
          });
        return {
          selectionKey,
          assets: [...existing, ...additions].slice(0, MAX_IMAGE_SELECTION),
        };
      });
    } catch (error) {
      Alert.alert(
        translate('Error'),
        error instanceof Error ? error.message : 'Failed to open image picker'
      );
    }
  };

  const saveImages = async (together: boolean) => {
    setShowSaveChoice(false);
    cancelTagGeneration();
    setSaving(true);
    try {
      const finalTags = [...tags];
      const pending = tagInput.replace(/^#/, '').trim();
      if (pending && !finalTags.includes(pending)) finalTags.push(pending);
      const savedAutoTags = autoTagsRef.current.filter((t) => finalTags.includes(t));
      const options = {
        title: title.trim() || undefined,
        note: note.trim() || undefined,
        tags: finalTags.length > 0 ? finalTags : undefined,
        autoTags: savedAutoTags.length > 0 ? savedAutoTags : undefined,
      };
      let savedItems: ImageItem[];
      if (together) {
        savedItems = [await addImage(selectedAssets, options)];
      } else {
        savedItems = [];
        for (const asset of selectedAssets) savedItems.push(await addImage(asset, options));
      }
      setTitle('');
      setTags([]);
      setAutoTags([]);
      autoTagsRef.current = [];
      setTagInput('');
      setNote('');
      setEditedSelection(null);
      if (savedItems[0]) {
        for (const item of savedItems) await saveRelatedItems(item);
        onSaved?.(savedItems[0]);
      }
      onClose();
    } catch (e) {
      console.error('Failed to save image:', e);
      Alert.alert(translate('Error'), e instanceof Error ? e.message : 'Failed to save image');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (selectedAssets.length === 0 || saving) return;
    if (selectedAssets.length > 1) {
      Keyboard.dismiss();
      setShowSaveChoice(true);
      return;
    }

    void saveImages(false);
  };

  if (!selectedAssets.length && !visible) {
    return null;
  }

  const canSave = selectedAssets.length > 0 && !saving;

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
          {shareProgress && (
            <Text
              accessibilityLiveRegion="polite"
              className="absolute left-24 right-24 text-center font-sans text-sm text-gray9"
              style={{ top: insets.top + 12 }}
            >
              {shareProgress}
            </Text>
          )}
          <ModalSaveButton>
            <Button
              size="small"
              accessibilityLabel={translate('Save image')}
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
            <LocalizedText>Add a new image</LocalizedText>
          </ModalHeaderTitle>
          <ScrollView
            className="flex-1 w-full"
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <View className="px-10 pb-6">
              <Text className="text-center font-sans text-sm leading-relaxed text-gray9">
                <LocalizedText>
                  Save images from your gallery to your board with tags and notes.
                </LocalizedText>
              </Text>
            </View>
            <View className="items-center px-6 pb-6">
              {selectedAssets[0] && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={translate('Change selected images')}
                  accessibilityHint={translate('Opens the image picker to replace the selection')}
                  onPress={() => void handleEditSelection()}
                  className="overflow-hidden rounded-2xl bg-gray3"
                  style={{
                    height: 240,
                    maxWidth: '100%',
                    aspectRatio: Math.min(Math.max(aspectRatio, 0.75), 1.6),
                    alignSelf: 'center',
                  }}
                >
                  <ExpoImage
                    source={{ uri: selectedAssets[0].uri }}
                    contentFit="cover"
                    style={StyleSheet.absoluteFill}
                    onLoad={(e) => {
                      if (e.source.width && e.source.height) {
                        setAspectRatio(e.source.width / e.source.height);
                      }
                    }}
                  />
                  {selectedAssets.length > 1 && (
                    <View className="absolute right-3 top-3 min-w-8 h-8 items-center justify-center rounded-full bg-black/80 px-3">
                      <Text className="font-sans-bold text-lg text-white">
                        +{selectedAssets.length - 1}
                      </Text>
                    </View>
                  )}
                </Pressable>
              )}
            </View>

            {/* Title Input */}
            <View className="mx-6 mb-3 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4 py-3.5">
              <Type size={20} color={themeColors.gray10} />

              <TextInput
                ref={titleInputRef}
                value={title}
                onChangeText={setTitle}
                placeholder={translate('Add a title to this image')}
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
                  placeholder={translate('Add a text note to this image...')}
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
            {selectedAssets.length > 0 && selectedAssets.length < MAX_IMAGE_SELECTION && (
              <Button
                accessibilityLabel={translate('Add images')}
                icon={<ImagePlus size={20} />}
                onPress={() => void handleAddImages()}
              />
            )}
          </ActionFooter>
          {showSaveChoice && (
            <View className="absolute inset-0 justify-end" style={{ zIndex: 30, elevation: 30 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate('Cancel')}
                onPress={() => setShowSaveChoice(false)}
                style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]}
              />
              <View
                className="bg-gray2 rounded-3xl mx-4 px-6 pt-6 gap-4 border border-gray4"
                style={{
                  marginBottom: Math.max(insets.bottom, 12) + 64,
                  paddingBottom: 24,
                }}
              >
                <Text className="font-sans-semibold text-2xl text-center text-gray13">
                  <LocalizedText>How would you like to save these images?</LocalizedText>
                </Text>
                <Text className="font-sans text-base text-center text-gray9">
                  {selectedAssets.length} {translate('images selected')}
                </Text>
                <Button
                  accessibilityLabel={translate('Separate cards')}
                  text={translate('Separate cards')}
                  variant="primary"
                  onPress={() => void saveImages(false)}
                />
                <Button
                  accessibilityLabel={translate('Same card')}
                  text={translate('Same card')}
                  onPress={() => void saveImages(true)}
                />
              </View>
            </View>
          )}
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
