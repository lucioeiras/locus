import { metadataErrorMessage } from '@/lib/network/metadataRequest';
import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Image as ExpoImage } from 'expo-image';
import { Check } from '@keyline-icons/react-native/icons/check';
import { Search } from '@keyline-icons/react-native/icons/search';
import { SquarePen } from '@keyline-icons/react-native/icons/square-pen';
import { Tv } from '@keyline-icons/react-native/icons/tv';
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

import { ActionFooter } from '@/components/ActionFooter';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { ModalSaveButton } from '@/components/ModalSaveButton';
import { ModalHeaderTitle } from '@/components/ModalHeaderTitle';
import { Button } from '@/components/Button';
import { AddItemModalShell } from '@/components/modals/AddItemModalShell';
import { TagsBox } from '@/components/TagsBox';
import { useNewRelatedCards } from '@/components/modals/useNewRelatedCards';
import { useLibraryData } from '@/hooks/useLibrary';
import type { TvShowItem } from '@/lib/library/types';
import {
  getBackdropUrl,
  getPosterUrl,
  getReleaseYear,
  getTmdbKeyInfo,
  getTmdbTvShowDetails,
  searchTmdbTvShows,
  type TmdbTvShowDetails,
  type TmdbTvShowResult,
} from '@/lib/movies/tmdb';
import { generateAutoTags } from '@/lib/tags/autoTags';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

type NewTvShowModalProps = {
  visible: boolean;
  embedded?: boolean;
  typePicker?: ReactNode;
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: TvShowItem) => void;
};

export function NewTvShowModal({
  visible,
  embedded = false,
  typePicker,
  onClose,
  onDismiss,
  onSaved,
}: NewTvShowModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const { addTvShowItem, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const insets = useSafeAreaInsets();
  const searchInputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoTagsRef = useRef<string[]>([]);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TmdbTvShowResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedShow, setSelectedShow] = useState<TmdbTvShowDetails | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [autoTags, setAutoTags] = useState<string[]>([]);

  const [searchError, setSearchError] = useState<string | null>(null);
  const requestController = useRef<AbortController | null>(null);
  const requestRef = useRef(0);
  const invalidateRequests = useCallback(() => {
    requestRef.current += 1;
    requestController.current?.abort();
    requestController.current = null;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = null;
  }, []);

  useEffect(() => invalidateRequests, [visible, invalidateRequests]);
  // A parent can hide the form without invoking its close action.
  const [previousVisible, setPreviousVisible] = useState(visible);
  if (previousVisible !== visible) {
    setPreviousVisible(visible);
    setSearchError(null);
    setIsSearching(false);
    setIsLoadingDetails(false);
  }

  const {
    generate: generateSessionTags,
    status: tagStatus,
    rememberRemovedTag,
    filterRemoved,
    cancel: cancelTagGeneration,
  } = useAutoTagSession(visible, saving, JSON.stringify([selectedShow?.id, note]));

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
      for (const tag of newAutoTags) {
        if (!combined.includes(tag)) combined.push(tag);
      }
      if (combined.length === previous.length) return;
      autoTagsRef.current = combined;
      setAutoTags(combined);
      setTags((current) => {
        const merged = current.filter((tag) => !previous.includes(tag));
        for (const tag of combined) {
          if (!merged.includes(tag)) merged.push(tag);
        }
        return merged;
      });
    },
    [filterRemoved]
  );

  useEffect(() => {
    let mounted = true;
    if (visible) {
      getTmdbKeyInfo().then((info) => {
        if (mounted && info.source !== 'none') {
          setTimeout(() => mounted && searchInputRef.current?.focus(), 100);
        }
      });
    }
    return () => {
      mounted = false;
    };
  }, [visible]);

  const handleQueryChange = (text: string) => {
    invalidateRequests();
    const request = requestRef.current;
    const controller = new AbortController();
    requestController.current = controller;
    setIsLoadingDetails(false);
    setResults([]);
    setSearchError(null);
    setQuery(text);
    setSelectedShow(null);
    if (!text.trim()) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const found = await searchTmdbTvShows(text.trim(), undefined, controller.signal);
        if (request === requestRef.current) setResults(found);
      } catch (error) {
        if (request !== requestRef.current) return;
        setSearchError(metadataErrorMessage(error));
        setResults([]);
      } finally {
        if (request === requestRef.current) setIsSearching(false);
      }
    }, 350);
  };

  const handleSelectShow = async (result: TmdbTvShowResult) => {
    invalidateRequests();
    const request = requestRef.current;
    const controller = new AbortController();
    requestController.current = controller;
    setIsSearching(false);
    setIsLoadingDetails(true);
    try {
      const details = await getTmdbTvShowDetails(result.id, undefined, controller.signal);
      if (request !== requestRef.current) return;
      setSelectedShow(details);
      const generated = generateAutoTags({
        title: details.name,
        type: 'tvshow',
        existingTags,
      });
      const genreTags = (details.genres ?? []).map((genre) =>
        genre.name
          .toLowerCase()
          .replace(/[^\w\s-]/g, '')
          .trim()
      );
      updateAutoTags(Array.from(new Set([...generated, ...genreTags].filter(Boolean))));
    } catch (error) {
      if (request !== requestRef.current) return;

      Alert.alert(translate('Error'), translate(metadataErrorMessage(error)));
    } finally {
      if (request === requestRef.current) setIsLoadingDetails(false);
    }
  };

  const handleClearSearch = () => {
    invalidateRequests();
    setIsLoadingDetails(false);
    setSearchError(null);
    setQuery('');
    setResults([]);
    setSelectedShow(null);
    setIsSearching(false);
    searchInputRef.current?.focus();
  };

  const resetAndClose = () => {
    invalidateRequests();
    setIsLoadingDetails(false);
    cancelTagGeneration();
    setSearchError(null);
    setQuery('');
    setResults([]);
    setIsSearching(false);
    setSelectedShow(null);
    setTags([]);
    setAutoTags([]);
    autoTagsRef.current = [];
    setTagInput('');
    setNote('');
    onClose();
  };

  const handleClose = () => {
    if (!saving) resetAndClose();
  };

  useEffect(() => {
    if (Platform.OS === 'web' || !visible || saving || !selectedShow) return;
    void generateSessionTags({
      title: selectedShow.name,
      text: selectedShow.overview,
      type: 'tvshow',
      note: note.trim() || undefined,
      existingTags,
    }).then((tags) => {
      if (tags.length) updateAutoTags(tags);
    });
  }, [visible, saving, selectedShow, note, existingTags, generateSessionTags, updateAutoTags]);

  const handleSave = async () => {
    if (!selectedShow || saving) return;
    cancelTagGeneration();
    setSaving(true);
    try {
      const details = selectedShow;
      const finalTags = [...tags];
      const pending = tagInput.replace(/^#/, '').trim();
      if (pending && !finalTags.includes(pending)) finalTags.push(pending);
      const savedAutoTags = autoTagsRef.current.filter((tag) => finalTags.includes(tag));
      const seasons = (details.seasons ?? []).map((season) => ({
        tmdbId: season.id,
        seasonNumber: season.season_number,
        name: season.name,
        poster: getPosterUrl(season.poster_path, 'w342') || undefined,
        overview: season.overview || undefined,
        airDate: season.air_date || undefined,
        episodeCount: season.episode_count,
      }));
      const item = await addTvShowItem(
        {
          tmdbId: details.id,
          title: details.name,
          originalTitle: details.original_name || undefined,
          poster: getPosterUrl(details.poster_path, 'w500'),
          backdrop: getBackdropUrl(details.backdrop_path, 'w780') || undefined,
          firstAirDate: details.first_air_date || undefined,
          releaseYear: getReleaseYear(details.first_air_date) || undefined,
          overview: details.overview || undefined,
          voteAverage: details.vote_average,
          genres: details.genres?.map((genre) => genre.name),
          seasons,
        },
        {
          tags: finalTags.length ? finalTags : undefined,
          autoTags: savedAutoTags.length ? savedAutoTags : undefined,
          note: note.trim() || undefined,
        }
      );
      resetAndClose();
      await saveRelatedItems(item);
      onSaved?.(item);
    } catch (error) {
      console.error('Failed to save TV show:', error);
      Alert.alert(
        translate('Error'),
        error instanceof Error ? error.message : 'Failed to save TV show'
      );
    } finally {
      setSaving(false);
    }
  };

  const canSave = selectedShow !== null && !saving;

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
          style={{ paddingTop: embedded ? 0 : Math.max(insets.top, 16) }}
          className="flex-1 w-full relative"
        >
          <ModalCloseButton onPress={handleClose} disabled={saving} embedded={embedded} />
          <ModalSaveButton embedded={embedded}>
            <Button
              size="small"
              accessibilityLabel={translate('Save TV show')}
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
            <LocalizedText>Add TV show</LocalizedText>
          </ModalHeaderTitle>
          <ScrollView
            className="flex-1 w-full"
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {typePicker && <View style={{ marginBottom: 20 }}>{typePicker}</View>}
            <View className="px-10 pb-6">
              <Text className="text-center font-sans text-sm leading-relaxed text-gray9">
                <LocalizedText>
                  Search TV shows from The Movie Database (TMDB) to add to your library.
                </LocalizedText>
              </Text>
            </View>

            {selectedShow ? (
              <View className="mx-6 mb-3 flex-row items-center gap-4 rounded-2xl bg-gray3 p-4">
                <View className="w-16 h-24 rounded-lg bg-gray4 overflow-hidden items-center justify-center">
                  {selectedShow.poster_path ? (
                    <ExpoImage
                      source={{
                        uri: getPosterUrl(selectedShow.poster_path, 'w185'),
                      }}
                      className="w-full h-full"
                      contentFit="cover"
                    />
                  ) : (
                    <Tv size={24} color={themeColors.gray7} />
                  )}
                </View>
                <View className="flex-1 gap-2">
                  <Text className="font-sans-semibold text-lg text-gray13" numberOfLines={1}>
                    {selectedShow.name}
                  </Text>
                  <Text className="font-sans text-base text-gray9" numberOfLines={1}>
                    {getReleaseYear(selectedShow.first_air_date) || '—'}
                    {` • ${translate('%{count} seasons', {
                      count: selectedShow.seasons?.length ?? 0,
                    })}`}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setSelectedShow(null)}
                  hitSlop={10}
                  className="p-2 rounded-full bg-gray4 active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel={translate('Change TV show')}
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
                  onChangeText={handleQueryChange}
                  placeholder={translate('Search TV show title...')}
                  placeholderTextColor={themeColors.gray7}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="search"
                  className="flex-1 font-sans text-lg text-gray13 leading-tight"
                  style={styles.borderlessInput}
                  underlineColorAndroid="transparent"
                  clearButtonMode="never"
                  accessibilityLabel={translate('Search TV shows')}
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
            {!selectedShow && (
              <View className="w-full">
                {isLoadingDetails && (
                  <View className="py-8 items-center justify-center">
                    <ActivityIndicator size={24} color={themeColors.blue2} />
                    <Text className="font-sans text-sm text-gray9 mt-2">
                      <LocalizedText>Loading TV show details...</LocalizedText>
                    </Text>
                  </View>
                )}
                {!isLoadingDetails &&
                  results.map((result) => (
                    <Pressable
                      key={result.id}
                      onPress={() => handleSelectShow(result)}
                      className="flex-row items-center gap-5 px-8 py-5 active:bg-gray3"
                      accessibilityRole="button"
                    >
                      <View className="w-12 h-16 rounded-md bg-gray4 overflow-hidden items-center justify-center">
                        {result.poster_path ? (
                          <ExpoImage
                            source={{
                              uri: getPosterUrl(result.poster_path, 'w185'),
                            }}
                            className="w-full h-full"
                            contentFit="cover"
                          />
                        ) : (
                          <Tv size={24} color={themeColors.gray7} />
                        )}
                      </View>
                      <View className="flex-1 gap-1.5">
                        <Text className="font-sans-medium text-base text-gray12" numberOfLines={1}>
                          {result.name}
                        </Text>
                        <Text className="font-sans text-sm text-gray9" numberOfLines={1}>
                          {getReleaseYear(result.first_air_date) || '—'}
                          {result.original_name && result.original_name !== result.name
                            ? ` • ${result.original_name}`
                            : ''}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                {!isLoadingDetails &&
                  results.length === 0 &&
                  query.trim().length > 1 &&
                  !isSearching &&
                  !searchError && (
                    <View className="py-12 items-center justify-center">
                      <Tv size={32} color={themeColors.gray6} strokeWidth={2} />
                      <Text className="font-sans text-sm text-gray7 mt-3">
                        <LocalizedText>No TV shows found for "</LocalizedText>
                        {query}
                        <LocalizedText>"</LocalizedText>
                      </Text>
                    </View>
                  )}
              </View>
            )}

            {selectedShow && (
              <View>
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
                        'Add personal thoughts or notes about this TV show...'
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
