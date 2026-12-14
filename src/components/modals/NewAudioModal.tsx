import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Check } from '@keyline-icons/react-native/icons/check';
import { Mic } from '@keyline-icons/react-native/icons/mic';
import { SquarePen } from '@keyline-icons/react-native/icons/square-pen';
import { Type } from '@keyline-icons/react-native/icons/type';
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
import type { PickedAudioAsset } from '@/lib/library/storage';
import type { AudioItem } from '@/lib/library/types';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

type NewAudioModalProps = {
  visible: boolean;
  asset: PickedAudioAsset | null;
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: AudioItem) => void;
};

export function NewAudioModal({ visible, asset, onClose, onDismiss, onSaved }: NewAudioModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const { addAudio, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const insets = useSafeAreaInsets();
  const titleInputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);
  const autoTagsRef = useRef<string[]>([]);
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [autoTags, setAutoTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const player = useAudioPlayer(asset?.uri ?? null);
  const playerStatus = useAudioPlayerStatus(player);
  const {
    generate: generateSessionTags,
    status: tagStatus,
    rememberRemovedTag,
    filterRemoved,
    cancel: cancelTagGeneration,
  } = useAutoTagSession(visible, saving, JSON.stringify([title, note, asset?.uri]));

  const existingTags = useMemo(
    () => (visible ? getTags().map((tag) => tag.tag) : []),
    [getTags, visible]
  );

  const updateAutoTags = useCallback(
    (newAutoTags: string[]) => {
      newAutoTags = filterRemoved(newAutoTags);
      if (!newAutoTags.length) return;
      const previous = autoTagsRef.current;
      const combined = [...previous];
      for (const tag of newAutoTags) if (!combined.includes(tag)) combined.push(tag);
      if (combined.length === previous.length) return;
      autoTagsRef.current = combined;
      setAutoTags(combined);
      setTags((current) => {
        const next = current.filter((tag) => !previous.includes(tag));
        for (const tag of combined) if (!next.includes(tag)) next.push(tag);
        return next;
      });
    },
    [filterRemoved]
  );

  const clearAutoTags = useCallback(() => {
    const remove = autoTagsRef.current;
    autoTagsRef.current = [];
    setAutoTags([]);
    setTags((current) => current.filter((tag) => !remove.includes(tag)));
  }, []);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => titleInputRef.current?.focus(), 100);
    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const cleanTitle = title.trim();
    const cleanNote = note.trim();
    if (!cleanTitle && !cleanNote) {
      const timer = setTimeout(clearAutoTags, 0);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(async () => {
      try {
        const generated = await generateSessionTags({
          title: cleanTitle || 'Recorded audio',
          note: cleanNote,
          type: 'audio',
          existingTags,
        });
        updateAutoTags(generated);
      } catch (error) {
        console.warn('Failed to generate audio tags:', error);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [visible, title, note, existingTags, clearAutoTags, updateAutoTags, generateSessionTags]);

  const resetForm = () => {
    setTitle('');
    setTags([]);
    setAutoTags([]);
    autoTagsRef.current = [];
    setTagInput('');
    setNote('');
  };

  const handleClose = () => {
    if (saving) return;
    cancelTagGeneration();
    player.pause();
    resetForm();
    onClose();
  };

  const handleSave = async () => {
    if (!asset || saving) return;
    cancelTagGeneration();
    setSaving(true);
    try {
      const finalTags = [...tags];
      const pendingTag = tagInput.replace(/^#/, '').trim();
      if (pendingTag && !finalTags.includes(pendingTag)) finalTags.push(pendingTag);
      const savedAutoTags = autoTagsRef.current.filter((tag) => finalTags.includes(tag));
      const item = await addAudio(asset, {
        title: title.trim() || undefined,
        note: note.trim() || undefined,
        tags: finalTags.length ? finalTags : undefined,
        autoTags: savedAutoTags.length ? savedAutoTags : undefined,
      });
      player.pause();
      resetForm();
      await saveRelatedItems(item);
      onSaved?.(item);
      onClose();
    } catch (error) {
      console.error('Failed to save audio:', error);
      Alert.alert(
        translate('Error'),
        error instanceof Error ? error.message : 'Failed to save audio'
      );
    } finally {
      setSaving(false);
    }
  };

  if (!asset && !visible) return null;
  const canSave = Boolean(asset) && !saving;
  const durationMs = asset?.durationMs ?? playerStatus.duration * 1000;
  const durationSeconds = Math.floor(durationMs / 1000);
  const durationLabel = `${Math.floor(durationSeconds / 60)}:${String(durationSeconds % 60).padStart(2, '0')}`;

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
        <View style={{ paddingTop: Math.max(insets.top, 16) }} className="flex-1 w-full relative">
          <ModalCloseButton onPress={handleClose} disabled={saving} />
          <ModalSaveButton>
            <Button
              size="small"
              accessibilityLabel={translate('Save audio')}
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
            <LocalizedText>Add a recording</LocalizedText>
          </ModalHeaderTitle>
          <ScrollView
            className="flex-1 w-full"
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View className="px-10 pb-6">
              <Text className="text-center font-sans text-sm leading-relaxed text-gray9">
                <LocalizedText>Add a title, tags and note to this audio.</LocalizedText>
              </Text>
            </View>
            <View className="items-center px-6 pb-6">
              <Pressable
                onPress={() => (playerStatus.playing ? player.pause() : player.play())}
                accessibilityRole="button"
                accessibilityLabel={
                  playerStatus.playing ? 'Pause recording preview' : 'Play recording preview'
                }
                className="h-28 w-28 items-center justify-center rounded-2xl bg-gray3 active:opacity-70"
              >
                <Mic size={30} color="#EF4444" strokeWidth={2} />
                <Text className="mt-2 font-sans-semibold text-xs text-gray9">
                  {playerStatus.playing ? 'Pause' : durationLabel}
                </Text>
              </Pressable>
            </View>

            <View className="mx-6 mb-3 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4 py-3.5">
              <Type size={20} color={themeColors.gray10} />
              <TextInput
                ref={titleInputRef}
                value={title}
                onChangeText={setTitle}
                placeholder={translate('Add a title to this audio')}
                placeholderTextColor={themeColors.gray7}
                returnKeyType="next"
                onSubmitEditing={() => tagsInputRef.current?.focus()}
                className="flex-1 font-sans text-lg text-gray13 leading-tight"
                style={styles.borderlessInput}
                underlineColorAndroid="transparent"
              />
            </View>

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
              onSubmitEditing={() => noteInputRef.current?.focus()}
              onRemoveTag={(removed) => {
                rememberRemovedTag(removed);
                autoTagsRef.current = autoTagsRef.current.filter((tag) => tag !== removed);
              }}
            />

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
                  placeholder={translate('Add a text note to this audio...')}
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
