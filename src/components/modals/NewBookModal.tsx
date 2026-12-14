import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Book } from '@keyline-icons/react-native/icons/book';
import { Check } from '@keyline-icons/react-native/icons/check';
import { Search } from '@keyline-icons/react-native/icons/search';
import { SquarePen } from '@keyline-icons/react-native/icons/square-pen';
import { X } from '@keyline-icons/react-native/icons/x';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

import { AddItemModalShell } from '@/components/modals/AddItemModalShell';

import { ActionFooter } from '@/components/ActionFooter';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { ModalSaveButton } from '@/components/ModalSaveButton';
import { ModalHeaderTitle } from '@/components/ModalHeaderTitle';
import { Button } from '@/components/Button';
import { BookCover } from '@/components/effects/BookCover';
import { TagsBox } from '@/components/TagsBox';
import { useNewRelatedCards } from '@/components/modals/useNewRelatedCards';
import { useLibraryData } from '@/hooks/useLibrary';
import { fetchBookByIsbn, normalizeIsbn, type BookMetadata } from '@/lib/books/isbn';
import type { BookItem } from '@/lib/library/types';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

type NewBookModalProps = {
  visible: boolean;
  embedded?: boolean;
  typePicker?: ReactNode;
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: BookItem) => void;
};

export function NewBookModal({
  visible,
  embedded = false,
  typePicker,
  onClose,
  onDismiss,
  onSaved,
}: NewBookModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const { addBookItem, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const insets = useSafeAreaInsets();

  const inputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);

  const [isbn, setIsbn] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [book, setBook] = useState<BookMetadata | null>(null);
  const currentIsbnRef = useRef(isbn);
  useEffect(() => {
    currentIsbnRef.current = isbn;
  }, [isbn]);
  const bookIsbnRef = useRef('');
  const [coverAspectRatio, setCoverAspectRatio] = useState<number>(2 / 3);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoTags, setAutoTags] = useState<string[]>([]);
  const autoTagsRef = useRef<string[]>([]);
  const searchController = useRef<AbortController | null>(null);
  useEffect(() => () => searchController.current?.abort(), [visible]);
  const lastSearchedIsbnRef = useRef<string>('');

  const {
    generate: generateSessionTags,
    status: tagStatus,
    rememberRemovedTag,
    filterRemoved,
    cancel: cancelTagGeneration,
  } = useAutoTagSession(visible, saving, JSON.stringify([isbn, note]));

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

  const handleSearch = useCallback(
    async (targetIsbn: string) => {
      const clean = normalizeIsbn(targetIsbn);
      if (!clean || clean.length < 9) return;
      if (clean === lastSearchedIsbnRef.current && book) return;

      searchController.current?.abort();
      const controller = new AbortController();
      searchController.current = controller;
      lastSearchedIsbnRef.current = clean;
      setLoading(true);
      setErrorMessage(null);

      try {
        const result = await fetchBookByIsbn(clean, undefined, controller.signal);
        if (controller.signal.aborted || normalizeIsbn(currentIsbnRef.current) !== clean) return;
        bookIsbnRef.current = clean;

        setBook(result);
        setErrorMessage(null);
      } catch (e) {
        if (!controller.signal.aborted && normalizeIsbn(currentIsbnRef.current) === clean) {
          setBook(null);
          clearAutoTags();
          setErrorMessage(e instanceof Error ? e.message : 'Could not find book for this ISBN.');
        }
      } finally {
        if (searchController.current === controller) setLoading(false);
      }
    },
    [book, clearAutoTags]
  );

  useEffect(() => {
    if (!visible || saving || !book || normalizeIsbn(isbn) !== bookIsbnRef.current) return;
    void generateSessionTags({
      title: book.title,
      text: `${book.authors.join(' ')}\n${book.description || ''}`,
      author: book.authors[0],
      note: note.trim() || undefined,
      type: 'book',
      existingTags,
    }).then(updateAutoTags);
  }, [visible, saving, book, isbn, note, existingTags, generateSessionTags, updateAutoTags]);

  const handleIsbnChange = (newIsbn: string) => {
    searchController.current?.abort();
    setLoading(false);
    setIsbn(newIsbn);
    const clean = normalizeIsbn(newIsbn);
    if (!clean) {
      setBook(null);
      setErrorMessage(null);
      clearAutoTags();
      lastSearchedIsbnRef.current = '';
    }
  };

  // Auto-search when user pastes or types a 10 or 13-character ISBN
  useEffect(() => {
    const clean = normalizeIsbn(isbn);
    if (clean.length === 10 || clean.length === 13) {
      const timer = setTimeout(() => {
        handleSearch(clean);
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [isbn, handleSearch]);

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
    searchController.current?.abort();
    cancelTagGeneration();
    setIsbn('');
    setBook(null);
    setCoverAspectRatio(2 / 3);
    setErrorMessage(null);
    setTags([]);
    setAutoTags([]);
    autoTagsRef.current = [];
    setTagInput('');
    setNote('');
    lastSearchedIsbnRef.current = '';
    onClose();
  };

  const handleClearIsbn = () => {
    setIsbn('');
    setBook(null);
    setCoverAspectRatio(2 / 3);
    setErrorMessage(null);
    clearAutoTags();
    lastSearchedIsbnRef.current = '';
    inputRef.current?.focus();
  };

  const handleSave = async () => {
    if (!book || saving) return;

    cancelTagGeneration();
    setSaving(true);
    try {
      const finalTags = [...tags];
      const pending = tagInput.replace(/^#/, '').trim();
      if (pending && !finalTags.includes(pending)) {
        finalTags.push(pending);
      }
      const savedAutoTags = autoTagsRef.current.filter((t) => finalTags.includes(t));

      const item = await addBookItem(
        {
          isbn: book.isbn,
          title: book.title,
          authors: book.authors,
          cover: book.cover,
          coverAspectRatio: book.cover ? coverAspectRatio : undefined,
          description: book.description,
          publisher: book.publisher,
          publishedDate: book.publishedDate,
          pageCount: book.pageCount,
          url: book.url,
        },
        {
          tags: finalTags.length > 0 ? finalTags : undefined,
          autoTags: savedAutoTags.length > 0 ? savedAutoTags : undefined,
          note: note.trim() || undefined,
        }
      );

      handleClose();
      await saveRelatedItems(item);
      onSaved?.(item);
    } catch (e) {
      console.error('Failed to save book:', e);
      Alert.alert(translate('Error'), e instanceof Error ? e.message : 'Failed to save book');
    } finally {
      setSaving(false);
    }
  };

  const canSave = Boolean(book) && !saving && !loading;

  return (
    <AddItemModalShell
      visible={visible}
      embedded={embedded}
      onRequestClose={handleClose}
      onDismiss={onDismiss}
    >
      <KeyboardAvoidingView
        behavior={embedded ? undefined : Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <View
          style={{
            paddingTop: embedded ? 0 : Math.max(insets.top, 16),
          }}
          className="flex-1 w-full relative"
        >
          <ModalCloseButton onPress={handleClose} disabled={saving} embedded={embedded} />
          <ModalSaveButton embedded={embedded}>
            <Button
              size="small"
              accessibilityLabel={translate('Save book')}
              variant="primary"
              onPress={handleSave}
              disabled={!canSave}
              icon={
                saving ? (
                  <ActivityIndicator size={20} color={themeColors.gray13} />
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
          <ModalHeaderTitle embedded={embedded}>
            <LocalizedText>Add a new book</LocalizedText>
          </ModalHeaderTitle>
          <ScrollView
            className="flex-1 w-full"
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {typePicker && <View style={{ marginBottom: 20 }}>{typePicker}</View>}
            {/* Header */}
            <View className="px-10 pb-6">
              <Text className="text-center font-sans text-sm leading-relaxed text-gray9">
                <LocalizedText>
                  Enter the book&apos;s ISBN (10 or 13 digits) to automatically fetch its details,
                  authors, cover and synopsis.
                </LocalizedText>
              </Text>
            </View>

            {/* ISBN Input Section */}
            <View className="mx-6 mb-3 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4 py-3.5">
              <Book size={22} color={themeColors.gray10} />

              <TextInput
                ref={inputRef}
                value={isbn}
                onChangeText={handleIsbnChange}
                placeholder={translate('ISBN (e.g. 9780132350884)')}
                placeholderTextColor={themeColors.gray7}
                autoCapitalize="characters"
                autoCorrect={false}
                keyboardType="numbers-and-punctuation"
                returnKeyType="search"
                onSubmitEditing={() => handleSearch(isbn)}
                className="flex-1 font-sans text-lg text-gray13 leading-tight"
                style={styles.borderlessInput}
                underlineColorAndroid="transparent"
                clearButtonMode="never"
              />

              {loading ? (
                <ActivityIndicator size={18} color="#F59E0B" />
              ) : isbn.length > 0 ? (
                <View className="flex-row items-center gap-2">
                  <Pressable
                    onPress={() => handleSearch(isbn)}
                    hitSlop={8}
                    className="p-1.5 rounded-full bg-amber-500/20 items-center justify-center active:opacity-70"
                    accessibilityRole="button"
                    accessibilityLabel={translate('Search ISBN')}
                  >
                    <Search size={16} color="#F59E0B" strokeWidth={2} />
                  </Pressable>

                  <Pressable
                    onPress={handleClearIsbn}
                    hitSlop={8}
                    className="p-1.5 rounded-full bg-gray4 items-center justify-center active:opacity-70"
                    accessibilityRole="button"
                    accessibilityLabel={translate('Clear ISBN')}
                  >
                    <X size={12} color={themeColors.gray11} strokeWidth={2} />
                  </Pressable>
                </View>
              ) : null}
            </View>

            {/* Error Message */}
            {errorMessage && (
              <View className="mx-8 my-4 p-4 rounded-xl bg-pink1/10 border border-rose-800/60">
                <Text className="font-sans text-sm text-pink1 leading-relaxed">{errorMessage}</Text>
              </View>
            )}

            {/* Book Preview Section */}
            {book && (
              <View className="mx-6 mb-3 rounded-2xl bg-gray3 p-4">
                <View className="flex-row gap-5">
                  <BookCover
                    cover={book.cover}
                    title={book.title}
                    aspectRatio={coverAspectRatio}
                    onAspectRatioChange={setCoverAspectRatio}
                    className="w-20 shadow-md"
                    roundedCorners
                  />

                  <View className="flex-1 justify-center gap-2">
                    <Text
                      className="font-sans-medium text-xl text-gray13 leading-snug"
                      numberOfLines={3}
                    >
                      {book.title}
                    </Text>

                    {book.authors.length > 0 && (
                      <Text
                        className="font-sans text-base text-amber3 leading-tight"
                        numberOfLines={2}
                      >
                        {book.authors.join(', ')}
                      </Text>
                    )}

                    <View className="flex-row flex-wrap items-center gap-2 mt-1">
                      {book.publishedDate && (
                        <Text className="font-sans text-sm text-gray10">
                          {book.publishedDate.split('-')[0]}
                        </Text>
                      )}
                      {book.pageCount && (
                        <Text className="font-sans text-sm text-gray9">
                          <LocalizedText>• </LocalizedText>
                          {book.pageCount} <LocalizedText>pgs</LocalizedText>
                        </Text>
                      )}
                      {book.publisher && (
                        <Text className="font-sans text-sm text-gray9" numberOfLines={1}>
                          <LocalizedText>• </LocalizedText>
                          {book.publisher}
                        </Text>
                      )}
                    </View>
                  </View>
                </View>

                {book.description ? (
                  <Text className="font-sans text-xs text-gray9 leading-relaxed" numberOfLines={4}>
                    {book.description}
                  </Text>
                ) : null}
              </View>
            )}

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
                  placeholder={translate('Add a personal note about this book...')}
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
    </AddItemModalShell>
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
      paddingBottom: 120,
    },
    borderlessInput: {
      borderWidth: 0,
      backgroundColor: 'transparent',
    },
  });
