import { metadataErrorMessage } from '@/lib/network/metadataRequest';
import { useAutoTagSession } from '@/lib/ai/useAutoTagSession';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Image as ExpoImage } from 'expo-image';
import { Check } from '@keyline-icons/react-native/icons/check';
import { Clapperboard } from '@keyline-icons/react-native/icons/clapperboard';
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
import type { MovieItem } from '@/lib/library/types';
import {
  getBackdropUrl,
  getPosterUrl,
  getReleaseYear,
  getTmdbKeyInfo,
  getTmdbMovieDetails,
  searchTmdbMovies,
  type TmdbMovieDetails,
  type TmdbMovieResult,
} from '@/lib/movies/tmdb';
import { generateAutoTags } from '@/lib/tags/autoTags';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

type NewMovieModalProps = {
  visible: boolean;
  embedded?: boolean;
  typePicker?: ReactNode;
  onClose: () => void;
  onDismiss?: () => void;
  onSaved?: (item: MovieItem) => void;
};

export function NewMovieModal({
  visible,
  embedded = false,
  typePicker,
  onClose,
  onDismiss,
  onSaved,
}: NewMovieModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const { addMovieItem, getTags } = useLibraryData();
  const { relatedSection, relatedAction, relatedPicker, saveRelatedItems } =
    useNewRelatedCards(visible);
  const insets = useSafeAreaInsets();

  const searchInputRef = useRef<TextInput>(null);
  const tagsInputRef = useRef<TextInput>(null);
  const noteInputRef = useRef<TextInput>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TmdbMovieResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedMovie, setSelectedMovie] = useState<TmdbMovieDetails | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [autoTags, setAutoTags] = useState<string[]>([]);
  const autoTagsRef = useRef<string[]>([]);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  } = useAutoTagSession(visible, saving, JSON.stringify([selectedMovie?.id, note]));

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
    let mounted = true;

    if (visible) {
      getTmdbKeyInfo().then((info) => {
        if (!mounted) return;
        const exists = info.source !== 'none';
        if (exists) {
          setTimeout(() => {
            if (mounted) searchInputRef.current?.focus();
          }, 100);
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
    if (!text.trim()) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);

    searchTimerRef.current = setTimeout(async () => {
      try {
        const found = await searchTmdbMovies(text.trim(), undefined, controller.signal);
        if (request === requestRef.current) setResults(found);
      } catch (err) {
        if (request !== requestRef.current) return;
        setSearchError(metadataErrorMessage(err));
        setResults([]);
      } finally {
        if (request === requestRef.current) setIsSearching(false);
      }
    }, 350);
  };

  const handleSelectMovie = async (movieResult: TmdbMovieResult) => {
    invalidateRequests();
    const request = requestRef.current;
    const controller = new AbortController();
    requestController.current = controller;
    setIsSearching(false);
    setIsLoadingDetails(true);
    try {
      const details = await getTmdbMovieDetails(movieResult.id, undefined, controller.signal);
      if (request !== requestRef.current) return;
      setSelectedMovie(details);

      const generated = generateAutoTags({
        title: details.title,
        type: 'movie',
        existingTags,
      });

      const additionalTags: string[] = [];
      if (details.genres && details.genres.length > 0) {
        for (const g of details.genres) {
          if (g.name) {
            additionalTags.push(
              g.name
                .toLowerCase()
                .replace(/[^\w\s-]/g, '')
                .trim()
            );
          }
        }
      }

      const director = details.credits?.crew?.find((c) => c.job === 'Director')?.name;
      if (director) {
        additionalTags.push(
          director
            .toLowerCase()
            .replace(/[^\w\s-]/g, '')
            .trim()
        );
      }

      const merged = Array.from(new Set([...generated, ...additionalTags].filter(Boolean)));
      updateAutoTags(merged);
    } catch (e) {
      if (request !== requestRef.current) return;

      Alert.alert(translate('Error'), translate(metadataErrorMessage(e)));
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
    setSelectedMovie(null);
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
    if (Platform.OS === 'web' || !visible || saving || !selectedMovie) return;
    void generateSessionTags({
      title: selectedMovie.title,
      text: selectedMovie.overview,
      type: 'movie',
      note: note.trim() || undefined,
      existingTags,
    }).then((tags) => {
      if (tags.length) updateAutoTags(tags);
    });
  }, [visible, saving, selectedMovie, note, existingTags, generateSessionTags, updateAutoTags]);

  const handleSave = async () => {
    if (!selectedMovie || saving) return;

    cancelTagGeneration();
    setSaving(true);
    try {
      const movieDetails = selectedMovie;
      const finalTags = [...tags];
      const pending = tagInput.replace(/^#/, '').trim();
      if (pending && !finalTags.includes(pending)) {
        finalTags.push(pending);
      }
      const savedAutoTags = autoTagsRef.current.filter((t) => finalTags.includes(t));

      const director = movieDetails.credits?.crew?.find((c) => c.job === 'Director')?.name;
      const genres = movieDetails.genres?.map((g) => g.name);
      const posterUrl = getPosterUrl(movieDetails.poster_path, 'w500');
      const backdropUrl = getBackdropUrl(movieDetails.backdrop_path, 'w780');
      const releaseYear = getReleaseYear(movieDetails.release_date);

      const item = await addMovieItem(
        {
          tmdbId: movieDetails.id,
          title: movieDetails.title,
          originalTitle: movieDetails.original_title,
          poster: posterUrl,
          backdrop: backdropUrl || undefined,
          releaseDate: movieDetails.release_date || undefined,
          releaseYear: releaseYear || undefined,
          overview: movieDetails.overview || undefined,
          voteAverage: movieDetails.vote_average,
          genres: genres && genres.length > 0 ? genres : undefined,
          director: director || undefined,
          runtime: movieDetails.runtime || undefined,
          cast: movieDetails.credits?.cast?.slice(0, 20).map((person) => ({
            id: person.id,
            name: person.name,
            character: person.character || undefined,
            profilePath: person.profile_path || undefined,
          })),
        },
        {
          tags: finalTags.length > 0 ? finalTags : undefined,
          autoTags: savedAutoTags.length > 0 ? savedAutoTags : undefined,
          note: note.trim() || undefined,
        }
      );

      resetAndClose();
      await saveRelatedItems(item);
      onSaved?.(item);
    } catch (e) {
      console.error('Failed to save movie item:', e);
      Alert.alert(translate('Error'), e instanceof Error ? e.message : 'Failed to save movie item');
    } finally {
      setSaving(false);
    }
  };

  const canSave = selectedMovie !== null && !saving;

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
              accessibilityLabel={translate('Save movie')}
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
            <LocalizedText>Add movie</LocalizedText>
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
                  Search movies from The Movie Database (TMDB) to add to your library.
                </LocalizedText>
              </Text>
            </View>

            {/* Selected Movie Banner or Search Input */}
            {selectedMovie ? (
              <View className="mx-6 mb-3 flex-row items-center gap-4 rounded-2xl bg-gray3 p-4">
                <View className="w-16 h-24 rounded-lg bg-gray4 overflow-hidden items-center justify-center">
                  {selectedMovie.poster_path ? (
                    <ExpoImage
                      source={{
                        uri: getPosterUrl(selectedMovie.poster_path, 'w185'),
                      }}
                      className="w-full h-full"
                      contentFit="cover"
                    />
                  ) : (
                    <Clapperboard size={24} color={themeColors.gray7} />
                  )}
                </View>
                <View className="flex-1 gap-2">
                  <Text className="font-sans-semibold text-lg text-gray13" numberOfLines={1}>
                    {selectedMovie.title}
                  </Text>
                  <Text className="font-sans text-base text-gray9" numberOfLines={1}>
                    {getReleaseYear(selectedMovie.release_date) || '—'}
                    {selectedMovie.runtime ? ` • ${selectedMovie.runtime} ${translate('min')}` : ''}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setSelectedMovie(null)}
                  hitSlop={10}
                  className="p-2 rounded-full bg-gray4 active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel={translate('Change movie')}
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
                  placeholder={translate('Search movie title...')}
                  accessibilityLabel={translate('Search movies')}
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
            {/* Results List if no movie is selected yet */}
            {!selectedMovie && (
              <View className="w-full">
                {isLoadingDetails && (
                  <View className="py-8 items-center justify-center">
                    <ActivityIndicator size={24} color={themeColors.blue2} />
                    <Text className="font-sans text-sm text-gray9 mt-2">
                      <LocalizedText>Loading movie details...</LocalizedText>
                    </Text>
                  </View>
                )}

                {!isLoadingDetails &&
                  results.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => handleSelectMovie(item)}
                      className="flex-row items-center gap-5 px-8 py-5 active:bg-gray3"
                    >
                      <View className="w-12 h-16 rounded-md bg-gray4 overflow-hidden items-center justify-center">
                        {item.poster_path ? (
                          <ExpoImage
                            source={{
                              uri: getPosterUrl(item.poster_path, 'w185'),
                            }}
                            className="w-full h-full"
                            contentFit="cover"
                          />
                        ) : (
                          <Clapperboard size={24} color={themeColors.gray7} />
                        )}
                      </View>

                      <View className="flex-1 gap-1.5">
                        <Text className="font-sans-medium text-base text-gray12" numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text className="font-sans text-sm text-gray9" numberOfLines={1}>
                          {getReleaseYear(item.release_date) || '—'}
                          {item.original_title && item.original_title !== item.title
                            ? ` • ${item.original_title}`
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
                      <Clapperboard size={32} color={themeColors.gray6} strokeWidth={2} />
                      <Text className="font-sans text-sm text-gray7 mt-3">
                        <LocalizedText>No movies found for "</LocalizedText>
                        {query}
                        <LocalizedText>"</LocalizedText>
                      </Text>
                    </View>
                  )}
              </View>
            )}

            {/* Details Section when a movie is selected */}
            {selectedMovie && (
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
                      placeholder={translate('Add personal thoughts or notes about this movie...')}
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
