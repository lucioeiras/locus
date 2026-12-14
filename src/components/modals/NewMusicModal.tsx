import { metadataErrorMessage } from '@/lib/network/metadataRequest';
import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Image as ExpoImage } from 'expo-image';
import { Check } from '@keyline-icons/react-native/icons/check';
import { Disc } from '@keyline-icons/react-native/icons/disc';
import { EighthNote } from '@keyline-icons/react-native/icons/eighth-note';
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
import { TagsBox } from '@/components/TagsBox';
import { useNewRelatedCards } from '@/components/modals/useNewRelatedCards';
import { useLibraryData } from '@/hooks/useLibrary';
import type { MusicItem } from '@/lib/library/types';
import {
  formatDuration,
  formatReleaseYear,
  searchITunesMusic,
  type MusicMetadata,
} from '@/lib/music/itunes';
import { generateAutoTags } from '@/lib/tags/autoTags';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

type NewMusicModalProps = {
  visible: boolean;
  embedded?: boolean;
  typePicker?: ReactNode;
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: MusicItem) => void;
};

export function NewMusicModal({
  visible,
  embedded = false,
  typePicker,
  onClose,
  onDismiss,
  onSaved,
}: NewMusicModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const { addMusicItem, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const insets = useSafeAreaInsets();
  const searchInputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MusicMetadata[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedMusic, setSelectedMusic] = useState<MusicMetadata | null>(null);

  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [autoTags, setAutoTags] = useState<string[]>([]);
  const autoTagsRef = useRef<string[]>([]);

  const [searchError, setSearchError] = useState<string | null>(null);
  const requestController = useRef<AbortController | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRequestRef = useRef(0);
  const cancelCatalogSearch = useCallback(() => {
    requestController.current?.abort();
    searchRequestRef.current += 1;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
  }, []);
  useEffect(() => cancelCatalogSearch, [visible, cancelCatalogSearch]);

  const {
    generate: generateSessionTags,
    status: tagStatus,
    rememberRemovedTag,
    filterRemoved,
    cancel: cancelTagGeneration,
  } = useAutoTagSession(
    visible,
    saving,
    JSON.stringify([selectedMusic?.id, selectedMusic?.kind, note])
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

  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  const handleQueryChange = (text: string) => {
    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    setSearchError(null);
    setQuery(text);
    const request = ++searchRequestRef.current;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!text.trim()) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    setResults([]);

    searchTimerRef.current = setTimeout(async () => {
      try {
        const [songs, albums] = await Promise.all([
          searchITunesMusic(text.trim(), 'song', 15, undefined, controller.signal),
          searchITunesMusic(text.trim(), 'album', 15, undefined, controller.signal),
        ]);
        const found: MusicMetadata[] = [];
        for (let index = 0; index < Math.max(songs.length, albums.length); index++) {
          if (songs[index]) found.push(songs[index]);
          if (albums[index]) found.push(albums[index]);
        }
        if (request === searchRequestRef.current) setResults(found);
      } catch (err) {
        if (request === searchRequestRef.current) setSearchError(metadataErrorMessage(err));
      } finally {
        if (request === searchRequestRef.current) setIsSearching(false);
      }
    }, 350);
  };

  const handleSelectMusic = (music: MusicMetadata) => {
    setSelectedMusic(music);

    // Auto-generate tags based on the selected music metadata.
    const generated = generateAutoTags({
      title: music.title,
      author: music.artist,
      type: 'music',
      existingTags,
    });

    const additionalTags: string[] = [];
    if (music.artist) {
      additionalTags.push(
        music.artist
          .toLowerCase()
          .replace(/[^\w\s-]/g, '')
          .trim()
      );
    }
    if (music.genre) {
      additionalTags.push(
        music.genre
          .toLowerCase()
          .replace(/[^\w\s-]/g, '')
          .trim()
      );
    }

    const merged = Array.from(new Set([...generated, ...additionalTags].filter(Boolean)));
    updateAutoTags(merged);
  };

  const handleClearSearch = () => {
    handleQueryChange('');
    searchInputRef.current?.focus();
  };

  const resetModal = () => {
    requestController.current?.abort();
    setSearchError(null);
    cancelTagGeneration();
    ++searchRequestRef.current;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    setQuery('');
    setResults([]);
    setIsSearching(false);
    setSelectedMusic(null);
    setTags([]);
    setAutoTags([]);
    autoTagsRef.current = [];
    setTagInput('');
    setNote('');
    onClose();
  };

  const handleClose = () => {
    if (saving) return;
    resetModal();
  };

  useEffect(() => {
    if (Platform.OS === 'web' || !visible || saving || !selectedMusic) return;
    void generateSessionTags({
      title: selectedMusic.title,
      author: selectedMusic.artist,
      text: [selectedMusic.album, selectedMusic.genre].filter(Boolean).join(' '),
      type: 'music',
      note: note.trim() || undefined,
      existingTags,
    }).then((tags) => {
      if (tags.length) updateAutoTags(tags);
    });
  }, [visible, saving, selectedMusic, note, existingTags, generateSessionTags, updateAutoTags]);

  const handleSave = async () => {
    if (!selectedMusic || saving) return;

    cancelTagGeneration();
    setSaving(true);
    try {
      const finalTags = [...tags];
      const pending = tagInput.replace(/^#/, '').trim();
      if (pending && !finalTags.includes(pending)) {
        finalTags.push(pending);
      }
      const savedAutoTags = autoTagsRef.current.filter((t) => finalTags.includes(t));

      const item = await addMusicItem(
        {
          musicKind: selectedMusic.kind,
          title: selectedMusic.title,
          artist: selectedMusic.artist,
          album: selectedMusic.album,
          cover: selectedMusic.cover,
          previewUrl: selectedMusic.previewUrl,
          externalUrl: selectedMusic.externalUrl,
          durationMs: selectedMusic.durationMs,
          releaseDate: selectedMusic.releaseDate,
          genre: selectedMusic.genre,
        },
        {
          tags: finalTags.length > 0 ? finalTags : undefined,
          autoTags: savedAutoTags.length > 0 ? savedAutoTags : undefined,
          note: note.trim() || undefined,
        }
      );

      resetModal();
      await saveRelatedItems(item);
      onSaved?.(item);
    } catch (e) {
      console.error('Failed to save music item:', e);
      Alert.alert(translate('Error'), e instanceof Error ? e.message : 'Failed to save music item');
    } finally {
      setSaving(false);
    }
  };

  const canSave = selectedMusic !== null && !saving;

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
              accessibilityLabel={translate('Save %{item}', {
                item: translate(selectedMusic?.kind === 'album' ? 'Album' : 'Song'),
              })}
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
          <ModalHeaderTitle embedded={embedded}>
            <LocalizedText>Add music</LocalizedText>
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
                  Search songs or albums from the iTunes catalog to add to your library.
                </LocalizedText>
              </Text>
            </View>

            {/* Selected music banner or search input */}
            {selectedMusic ? (
              <View className="mx-6 mb-3 flex-row items-center gap-4 rounded-2xl bg-gray3 p-4">
                <ExpoImage
                  source={{ uri: selectedMusic.cover }}
                  className="w-24 h-24 rounded-lg bg-gray4"
                  contentFit="cover"
                />
                <View className="flex-1 gap-2">
                  <Text className="font-sans-semibold text-lg text-gray13" numberOfLines={1}>
                    {selectedMusic.title}
                  </Text>
                  <Text className="font-sans text-base text-gray10" numberOfLines={1}>
                    {selectedMusic.artist}
                  </Text>
                  {selectedMusic.kind === 'album' ? (
                    <Text className="font-sans text-sm text-gray9 mt-0.5">
                      <LocalizedText>Album</LocalizedText>
                      {selectedMusic.releaseDate &&
                        ` • ${formatReleaseYear(selectedMusic.releaseDate)}`}
                    </Text>
                  ) : selectedMusic.album ? (
                    <Text className="font-sans text-sm text-gray9 mt-0.5" numberOfLines={1}>
                      {selectedMusic.album}
                      {selectedMusic.releaseDate &&
                        ` • ${formatReleaseYear(selectedMusic.releaseDate)}`}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => setSelectedMusic(null)}
                  hitSlop={10}
                  className="p-2 rounded-full bg-gray4 active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel={translate('Change music selection')}
                >
                  <X size={16} color={themeColors.gray11} strokeWidth={2} />
                </Pressable>
              </View>
            ) : (
              <View className="mx-6 mb-3 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4 py-3.5">
                <Search size={20} color={themeColors.gray10} />

                <TextInput
                  ref={searchInputRef}
                  value={query}
                  onChangeText={(text) => handleQueryChange(text)}
                  placeholder={translate('Search song, album, or artist...')}
                  placeholderTextColor={themeColors.gray7}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  className="flex-1 font-sans text-lg text-gray13 leading-tight"
                  style={styles.borderlessInput}
                  underlineColorAndroid="transparent"
                  clearButtonMode="never"
                />

                {isSearching ? (
                  <ActivityIndicator size={16} color={themeColors.gray9} />
                ) : query.length > 0 ? (
                  <Pressable
                    onPress={handleClearSearch}
                    hitSlop={10}
                    className="p-1.5 rounded-full bg-gray4 items-center justify-center active:opacity-70"
                    accessibilityRole="button"
                    accessibilityLabel={translate('Clear search')}
                  >
                    <X size={12} color={themeColors.gray11} strokeWidth={2} />
                  </Pressable>
                ) : null}
              </View>
            )}

            {searchError && (
              <View className="px-8 py-4 gap-3">
                <Text accessibilityRole="alert" className="font-sans text-base text-red1">
                  {translate(searchError)}
                </Text>
                <Button
                  accessibilityLabel={translate('Try again')}
                  text={translate('Try again')}
                  onPress={() => handleQueryChange(query)}
                />
              </View>
            )}
            {/* Results list if no music is selected yet */}
            {!selectedMusic && (
              <View className="w-full">
                {results.map((item) => (
                  <Pressable
                    key={`${item.kind}-${item.id}`}
                    onPress={() => handleSelectMusic(item)}
                    className="flex-row items-center gap-5 px-8 py-5 active:bg-gray3"
                    accessibilityRole="button"
                    accessibilityLabel={translate('%{kind}: %{title}, %{artist}', {
                      kind: translate(item.kind === 'album' ? 'Album' : 'Song'),
                      title: item.title,
                      artist: item.artist,
                    })}
                  >
                    <View className="w-12 h-12 rounded-md bg-gray4 overflow-hidden">
                      {item.cover ? (
                        <ExpoImage
                          source={{ uri: item.cover }}
                          className="w-full h-full"
                          contentFit="cover"
                        />
                      ) : (
                        <View className="w-full h-full items-center justify-center">
                          <Disc size={24} color={themeColors.gray7} />
                        </View>
                      )}
                    </View>

                    <View className="flex-1 gap-1">
                      <Text className="font-sans-medium text-base text-gray12" numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text className="font-sans text-sm text-gray9" numberOfLines={1}>
                        {item.kind === 'album' ? 'Album' : 'Música'}{' '}
                        <LocalizedText>• </LocalizedText>
                        {item.artist}
                        {item.album ? ` • ${item.album}` : ''}
                        {item.kind === 'album' && item.releaseDate
                          ? ` • ${formatReleaseYear(item.releaseDate)}`
                          : ''}
                      </Text>
                    </View>

                    {item.durationMs && (
                      <Text className="font-sans text-xs text-gray7">
                        {formatDuration(item.durationMs)}
                      </Text>
                    )}
                  </Pressable>
                ))}

                {results.length === 0 &&
                  query.trim().length > 1 &&
                  !isSearching &&
                  !searchError && (
                    <View className="py-12 items-center justify-center">
                      <EighthNote size={32} color={themeColors.gray6} strokeWidth={2} />
                      <Text className="font-sans text-sm text-gray7 mt-3">
                        <LocalizedText>No songs or albums found for "</LocalizedText>
                        {query}
                        <LocalizedText>"</LocalizedText>
                      </Text>
                    </View>
                  )}
              </View>
            )}

            {/* Details section when music is selected */}
            {selectedMusic && (
              <View>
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
                <View className="py-5 px-6 gap-3">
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
                      placeholder={translate(
                        'Add personal thoughts or notes about this %{item}...',
                        {
                          item: translate(selectedMusic.kind === 'album' ? 'album' : 'song'),
                        }
                      )}
                      placeholderTextColor={themeColors.gray7}
                      multiline
                      textAlignVertical="top"
                      className="w-full font-sans text-base text-gray12 leading-relaxed min-h-[96px]"
                      style={styles.borderlessInput}
                      underlineColorAndroid="transparent"
                    />
                  </Pressable>
                </View>
              </View>
            )}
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
