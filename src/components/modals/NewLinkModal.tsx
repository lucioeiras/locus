import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Check } from '@keyline-icons/react-native/icons/check';
import { LinkIcon } from '@keyline-icons/react-native/icons/link';
import { SquarePen } from '@keyline-icons/react-native/icons/square-pen';
import { Type } from '@keyline-icons/react-native/icons/type';
import { X } from '@keyline-icons/react-native/icons/x';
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
import { type ResolvedMetadata, resolveUrlMetadata } from '@/lib/library/metadata';
import type { LinkUploadItem } from '@/lib/library/storage';
import { generateAutoTags } from '@/lib/tags/autoTags';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

type NewLinkModalProps = {
  visible: boolean;
  shareProgress?: string;
  initialUrl?: string;
  initialTitle?: string;
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: LinkUploadItem) => void;
};

export function NewLinkModal({
  visible,
  shareProgress,
  initialUrl,
  initialTitle,
  onClose,
  onDismiss,
  onSaved,
}: NewLinkModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const { addLinkItem, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);
  const titleInputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);

  const [url, setUrl] = useState(initialUrl ?? '');
  const [title, setTitle] = useState(initialTitle ?? '');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [resolvedMetadata, setResolvedMetadata] = useState<ResolvedMetadata | null>(null);
  const lastFetchedUrlRef = useRef<string>('');
  const resolvedInputUrlRef = useRef('');
  const [autoTags, setAutoTags] = useState<string[]>([]);
  const autoTagsRef = useRef<string[]>([]);

  const {
    generate: generateSessionTags,
    status: tagStatus,
    rememberRemovedTag,
    filterRemoved,
    cancel: cancelTagGeneration,
  } = useAutoTagSession(visible, saving, JSON.stringify([url, title, note]));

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
    const tagsToRemove = [...autoTagsRef.current];
    autoTagsRef.current = [];
    setAutoTags([]);
    setTags((prev) => prev.filter((t) => !tagsToRemove.includes(t)));
  }, []);

  const handleUrlChange = (newUrl: string) => {
    setUrl(newUrl);
    if (!newUrl.trim()) {
      setResolvedMetadata(null);
      resolvedInputUrlRef.current = '';
      lastFetchedUrlRef.current = '';
      clearAutoTags();
      return;
    }

    let target = newUrl.trim();
    if (!/^https?:\/\//i.test(target)) {
      target = `https://${target}`;
    }
    try {
      const parsed = new URL(target);
      if (parsed.hostname.includes('.') && parsed.hostname.length >= 4) {
        if (target !== lastFetchedUrlRef.current) {
          clearAutoTags();
          const instantTags = generateAutoTags({
            url: target,
            note: note.trim() || undefined,
            existingTags,
          });
          updateAutoTags(instantTags);
        }
      } else {
        lastFetchedUrlRef.current = '';
        clearAutoTags();
      }
    } catch {
      lastFetchedUrlRef.current = '';
      clearAutoTags();
    }
  };

  const handleClearUrl = () => {
    setUrl('');
    setResolvedMetadata(null);
    resolvedInputUrlRef.current = '';
    lastFetchedUrlRef.current = '';
    clearAutoTags();
    inputRef.current?.focus();
  };

  useEffect(() => {
    if (!visible) return;
    let targetUrl = url.trim();
    if (!targetUrl) return;
    if (!/^https?:\/\//i.test(targetUrl)) targetUrl = `https://${targetUrl}`;
    try {
      const parsed = new URL(targetUrl);
      if (!parsed.hostname.includes('.') || parsed.hostname.length < 4) return;
    } catch {
      return;
    }
    if (targetUrl === resolvedInputUrlRef.current) return;
    let active = true;
    const timer = setTimeout(async () => {
      lastFetchedUrlRef.current = targetUrl;
      try {
        const meta = await resolveUrlMetadata(targetUrl);
        if (!active) return;
        resolvedInputUrlRef.current = targetUrl;
        setResolvedMetadata(meta);
      } catch {
        // Metadata is optional; keep the user's local content usable.
      }
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [url, visible]);

  useEffect(() => {
    if (!visible || saving || !resolvedMetadata) return;
    const targetUrl = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    if (targetUrl !== resolvedInputUrlRef.current) return;
    const meta = resolvedMetadata;
    void generateSessionTags({
      title:
        title.trim() || ('title' in meta ? meta.title : 'siteTitle' in meta ? meta.siteTitle : ''),
      text: 'text' in meta ? meta.text : 'description' in meta ? meta.description : '',
      note: note.trim() || undefined,
      url: meta.url,
      origin: 'origin' in meta ? meta.origin : undefined,
      author: 'author' in meta ? meta.author : undefined,
      subreddit: 'subreddit' in meta ? meta.subreddit : undefined,
      type: meta.type,
      existingTags,
    }).then(updateAutoTags);
  }, [
    visible,
    saving,
    url,
    title,
    note,
    resolvedMetadata,
    existingTags,
    generateSessionTags,
    updateAutoTags,
  ]);

  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  const handleClose = () => {
    if (saving) return;
    cancelTagGeneration();
    setUrl('');
    setTitle('');
    setTags([]);
    setAutoTags([]);
    autoTagsRef.current = [];
    setTagInput('');
    setNote('');
    setResolvedMetadata(null);
    resolvedInputUrlRef.current = '';
    lastFetchedUrlRef.current = '';
    onClose();
  };

  const handleSave = async () => {
    let targetUrl = url.trim();
    if (!targetUrl || saving) return;

    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = `https://${targetUrl}`;
    }

    cancelTagGeneration();
    setSaving(true);
    try {
      const finalTags = [...tags];
      const pending = tagInput.replace(/^#/, '').trim();
      if (pending && !finalTags.includes(pending)) {
        finalTags.push(pending);
      }
      const savedAutoTags = autoTagsRef.current.filter((t) => finalTags.includes(t));

      const item = await addLinkItem(targetUrl, {
        title: title.trim() || undefined,
        tags: finalTags.length > 0 ? finalTags : undefined,
        autoTags: savedAutoTags.length > 0 ? savedAutoTags : undefined,
        note: note.trim() || undefined,
        preloadedMetadata: resolvedMetadata ?? undefined,
      });
      setUrl('');
      setTitle('');
      setTags([]);
      setAutoTags([]);
      autoTagsRef.current = [];
      setTagInput('');
      setNote('');
      setResolvedMetadata(null);
      resolvedInputUrlRef.current = '';
      lastFetchedUrlRef.current = '';
      await saveRelatedItems(item);
      onSaved?.(item);
      onClose();
    } catch (e) {
      console.error('Failed to save link:', e);
      Alert.alert(translate('Error'), e instanceof Error ? e.message : 'Failed to save link');
    } finally {
      setSaving(false);
    }
  };

  const canSave = url.trim().length > 0 && !saving;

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
              style={{ top: insets.top + 20, zIndex: 31 }}
            >
              {shareProgress}
            </Text>
          )}
          <ModalSaveButton>
            <Button
              size="small"
              accessibilityLabel={translate('Save link')}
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
            {shareProgress ? null : <LocalizedText>Add a new link</LocalizedText>}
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
                  You can add any link, but YouTube videos, Tweets, Reddit posts, and articles have
                  special views.
                </LocalizedText>
              </Text>
            </View>

            {/* Link Input */}
            <View className="mx-6 mb-3 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4 py-3.5">
              <LinkIcon size={20} color={themeColors.gray10} />

              <TextInput
                ref={inputRef}
                value={url}
                onChangeText={handleUrlChange}
                placeholder={translate('Type or paste your link here')}
                placeholderTextColor={themeColors.gray7}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="next"
                onSubmitEditing={() => {
                  titleInputRef.current?.focus();
                }}
                className="flex-1 font-sans text-lg text-gray13 leading-tight"
                style={styles.borderlessInput}
                underlineColorAndroid="transparent"
                clearButtonMode="never"
              />

              {url.length > 0 && (
                <Pressable
                  onPress={handleClearUrl}
                  hitSlop={10}
                  className="p-1.5 rounded-full bg-gray4 items-center justify-center active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel={translate('Clear link')}
                >
                  <X size={12} color={themeColors.gray11} strokeWidth={2} />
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
                placeholder={translate('Add a title here...')}
                placeholderTextColor={themeColors.gray7}
                returnKeyType="next"
                onSubmitEditing={() => {
                  tagsInputRef.current?.focus();
                }}
                className="flex-1 font-sans text-lg text-gray13 leading-tight"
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
                  placeholder={translate('Add a text note to this link...')}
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
