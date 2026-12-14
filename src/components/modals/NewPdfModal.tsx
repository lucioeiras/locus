import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Check } from '@keyline-icons/react-native/icons/check';
import { FileText } from '@keyline-icons/react-native/icons/file-text';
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
import { PdfPreview } from '@/components/PdfPreview';
import { TagsBox } from '@/components/TagsBox';
import { useNewRelatedCards } from '@/components/modals/useNewRelatedCards';
import { useLibraryData } from '@/hooks/useLibrary';
import type { PickedPdfAsset } from '@/lib/library/storage';
import type { PdfItem } from '@/lib/library/types';
import { isGibberishOrMachineId } from '@/lib/tags/autoTags';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

function getCleanPdfTitle(fileName?: string | null): string {
  if (!fileName) return '';
  const nameWithoutExt = fileName.replace(/\.[a-zA-Z0-9]{2,5}$/, '').trim();
  if (isGibberishOrMachineId(nameWithoutExt)) return '';
  return nameWithoutExt.replace(/[-_]+/g, ' ').trim();
}

type NewPdfModalProps = {
  visible: boolean;
  shareProgress?: string;
  pdfAsset: PickedPdfAsset | null;
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: PdfItem) => void;
};

export function NewPdfModal({
  visible,
  shareProgress,
  pdfAsset,
  onClose,
  onDismiss,
  onSaved,
}: NewPdfModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const titleInputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);
  const [autoTags, setAutoTags] = useState<string[]>([]);
  const autoTagsRef = useRef<string[]>([]);

  const { addPdf, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const insets = useSafeAreaInsets();

  const {
    generate: generateSessionTags,
    status: tagStatus,
    rememberRemovedTag,
    filterRemoved,
    cancel: cancelTagGeneration,
  } = useAutoTagSession(visible, saving, JSON.stringify([title, note, pdfAsset?.uri]));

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

  const fallbackTitle = getCleanPdfTitle(pdfAsset?.fileName);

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
          type: 'pdf',
          existingTags,
        });
        if (auto.length > 0) {
          updateAutoTags(auto);
        }
      } catch (e) {
        console.warn('Failed to generate pdf tags:', e);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [
    visible,
    title,
    note,
    fallbackTitle,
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
    if (!pdfAsset || saving) return;

    cancelTagGeneration();
    setSaving(true);
    try {
      const finalTags = [...tags];
      const pending = tagInput.replace(/^#/, '').trim();
      if (pending && !finalTags.includes(pending)) {
        finalTags.push(pending);
      }
      const savedAutoTags = autoTagsRef.current.filter((t) => finalTags.includes(t));

      const item = await addPdf(pdfAsset, {
        title: title.trim() || fallbackTitle || undefined,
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
      console.error('Failed to save PDF:', e);
      Alert.alert(translate('Error'), e instanceof Error ? e.message : 'Failed to save PDF');
    } finally {
      setSaving(false);
    }
  };

  if (!pdfAsset && !visible) {
    return null;
  }

  const canSave = Boolean(pdfAsset) && !saving;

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
              accessibilityLabel={translate('Save PDF')}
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
            <LocalizedText>Add a new PDF</LocalizedText>
          </ModalHeaderTitle>
          <ScrollView
            className="flex-1 w-full"
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <View className="items-center gap-4 px-10 pb-6">
              <View className="w-28 h-36 bg-gray13 rounded-lg shadow-md overflow-hidden items-center justify-center">
                {pdfAsset?.uri ? (
                  <PdfPreview uri={pdfAsset.uri} />
                ) : (
                  <FileText size={40} color="#ef4444" strokeWidth={2} />
                )}
              </View>
              <Text
                className="text-center font-sans text-sm leading-relaxed text-gray9"
                numberOfLines={2}
              >
                {pdfAsset?.fileName || translate('PDF Document')}
              </Text>
            </View>

            {/* Title Input */}
            <View className="mx-6 mb-3 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4 py-3.5">
              <Type size={20} color={themeColors.gray10} />

              <TextInput
                ref={titleInputRef}
                value={title}
                onChangeText={setTitle}
                placeholder={translate('Add a title to this PDF')}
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
                  placeholder={translate('Add a text note to this PDF...')}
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
