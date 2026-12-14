import { useAppTheme } from '@/lib/theme';
import { Button } from '@/components/Button';
import { ThemedModal } from '@/components/ThemedModal';
import { BlurTargetView, BlurView } from 'expo-blur';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from '@keyline-icons/react-native/icons/arrow-left';
import { Check } from '@keyline-icons/react-native/icons/check';
import { FilePlus } from '@keyline-icons/react-native/icons/file-plus';
import { Highlighter } from '@keyline-icons/react-native/icons/highlighter';
import { Minus } from '@keyline-icons/react-native/icons/minus';
import { Plus } from '@keyline-icons/react-native/icons/plus';
import { RotateCw } from '@keyline-icons/react-native/icons/rotate-cw';
import { Sliders2Horizontal } from '@keyline-icons/react-native/icons/sliders-2-horizontal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colorWithAlpha } from '@/lib/theme/palette';
import type { ArticleItem } from '@/lib/library/types';
import type { ArticleReadingBlock } from '@/lib/library/types';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';
import { openExternalLink } from '@/lib/linkOpening';
import ArticleReaderDOM from './ArticleReaderDOM.dom';
import ArticleReaderContent, {
  type ArticleReaderContentHandle,
  type ArticleReaderContentProps,
  type NewArticleHighlight,
} from './ArticleReaderContent.dom';
import { HighlightColorPill } from './HighlightColorPill';
import { ProgressiveBlur } from '@/components/effects/ProgressiveBlur';
import { READER_HEADER_HEIGHT } from '@/lib/articleReaderLayout';
import {
  applyHighlight,
  normalizeArticleBlocks,
  readerPlainText,
  reanchorHighlights,
  removeHighlight,
  type ArticleHighlight,
  type HighlightColor,
} from '@/lib/articleHighlights';
import { generateId } from '@/lib/library/storage';
import { EMPTY_READER_SELECTION, type ReaderSelectionState } from '@/lib/articleReaderSelection';
import type { ArticleReaderExtraction } from './ArticleReaderDOM.dom';
import {
  DEFAULT_ARTICLE_READER_PREFERENCES,
  loadArticleReaderPreferences,
  saveArticleReaderPreferences,
  type ArticleReaderPreferences,
} from '@/lib/articleReaderPreferences';

type Props = {
  article: ArticleItem;
  visible: boolean;
  onClose: () => void;
  loadContent?: () => Promise<ArticleReaderExtraction>;
  onSaveSelection: (text: string) => Promise<void>;
  onSaveHighlights: (highlights: ArticleHighlight[]) => Promise<void>;
  onSaveContent: (
    blocks: ArticleReadingBlock[],
    metadata: Pick<ArticleReaderExtraction, 'author' | 'publishedAt'>
  ) => Promise<void>;
};

function formatArticleDate(value: string | undefined, language: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language === 'pt' ? 'pt-BR' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  }).format(date);
}

function normalizedImageUrl(value: string): string {
  try {
    const url = new URL(value);
    const path = url.pathname.replace(/-\d+x\d+(?=\.[^./]+$)/i, '').toLowerCase();
    return `${url.hostname.toLowerCase()}${path}`;
  } catch {
    return value.split(/[?#]/, 1)[0].toLowerCase();
  }
}

function deduplicateArticleImages(blocks: ArticleReadingBlock[]): ArticleReadingBlock[] {
  const seen = new Set<string>();
  return blocks.filter((block) => {
    if (block.type !== 'image' || !block.src) return true;
    const key = normalizedImageUrl(block.src);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function ArticleReaderSurface(props: Omit<ArticleReaderContentProps, 'onReady'>) {
  const [ready, setReady] = useState(false);
  const handleReady = useCallback(async () => {
    setReady(true);
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: props.colors.gray2 }}>
      <ArticleReaderContent {...props} onReady={handleReady} />
      {!ready && (
        <View
          testID="article-reader-loading"
          className="absolute inset-0 items-center justify-center"
          style={{ backgroundColor: props.colors.gray2, zIndex: 10 }}
        >
          <ActivityIndicator
            color={props.colors.gray9}
            accessibilityLabel={translate('Loading preview…')}
          />
        </View>
      )}
    </View>
  );
}

export function ArticleReaderModal({
  article,
  visible,
  onClose,
  onSaveContent,
  onSaveSelection,
  onSaveHighlights,
  loadContent,
}: Props) {
  const { colors, isDark } = useAppTheme();
  const { width: windowWidth } = useWindowDimensions();
  const { language } = useLocalization();
  const insets = useSafeAreaInsets();
  const [html, setHtml] = useState<string | null>(null);
  const [sessionBlocks, setBlocks] = useState<ArticleReadingBlock[]>(
    deduplicateArticleImages(article.readingContent ?? [])
  );
  const savedContent = loadContent ? article.readingContent : undefined;
  // Highlights anchor to the text as it reads after a reload from the Markdown file.
  const blocks = useMemo(
    () =>
      normalizeArticleBlocks(
        savedContent?.length ? deduplicateArticleImages(savedContent) : sessionBlocks
      ),
    [savedContent, sessionBlocks]
  );
  const [sessionAuthor, setAuthor] = useState(article.author ?? '');
  const [sessionPublishedAt, setPublishedAt] = useState(article.publishedAt ?? '');
  const author = loadContent ? (article.author ?? sessionAuthor) : sessionAuthor;
  const publishedAt = loadContent
    ? (article.publishedAt ?? sessionPublishedAt)
    : sessionPublishedAt;
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [readerPreferences, setReaderPreferences] = useState<ArticleReaderPreferences>(
    DEFAULT_ARTICLE_READER_PREFERENCES
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const readerRef = useRef<ArticleReaderContentHandle>(null);
  const blurTargetRef = useRef<View>(null);
  const [selection, setSelection] = useState(EMPTY_READER_SELECTION);
  const [highlights, setHighlights] = useState<ArticleHighlight[]>(article.readingHighlights ?? []);
  const [pickingColor, setPickingColor] = useState(false);
  const [highlightFailed, setHighlightFailed] = useState(false);
  const handleSelectionStateChange = useCallback(async (state: ReaderSelectionState) => {
    setSelection(state);
    if (!state.text) setPickingColor(false);
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadArticleReaderPreferences().then((preferences) => {
      if (mounted) setReaderPreferences(preferences);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const updateReaderPreferences = useCallback((update: Partial<ArticleReaderPreferences>) => {
    setReaderPreferences((current) => {
      const next = { ...current, ...update };
      void saveArticleReaderPreferences(next);
      return next;
    });
  }, []);

  const plainText = useMemo(() => readerPlainText(blocks), [blocks]);
  const anchoredHighlights = useMemo(
    () => reanchorHighlights(highlights, plainText),
    [highlights, plainText]
  );
  const highlightsRef = useRef(highlights);
  useEffect(() => {
    highlightsRef.current = highlights;
  }, [highlights]);
  const persistHighlights = useCallback(
    async (next: ArticleHighlight[]) => {
      const previous = highlightsRef.current;
      highlightsRef.current = next;
      setHighlights(next);
      setHighlightFailed(false);
      try {
        await onSaveHighlights(next);
      } catch {
        highlightsRef.current = previous;
        setHighlights(previous);
        setHighlightFailed(true);
      }
    },
    [onSaveHighlights]
  );
  const handleCreateHighlight = useCallback(
    async (input: NewArticleHighlight) => {
      const current = highlightsRef.current;
      const anchored = reanchorHighlights(current, plainText);
      // Highlights whose text is missing from this extraction are kept untouched.
      const unanchored = current.filter((entry) => !anchored.some((a) => a.id === entry.id));
      const highlight: ArticleHighlight = {
        ...input,
        id: generateId(),
        createdAt: new Date().toISOString(),
      };
      setPickingColor(false);
      await persistHighlights([...applyHighlight(anchored, highlight, plainText), ...unanchored]);
    },
    [persistHighlights, plainText]
  );
  const selectedHighlight = selection.highlightId
    ? anchoredHighlights.find((entry) => entry.id === selection.highlightId)
    : undefined;
  const handlePickColor = useCallback(
    (color: HighlightColor) => {
      updateReaderPreferences({ highlightColor: color });
      readerRef.current?.highlight(color);
    },
    [updateReaderPreferences]
  );
  const handleRemoveHighlight = useCallback(() => {
    if (!selectedHighlight) return;
    void persistHighlights(removeHighlight(highlightsRef.current, selectedHighlight.id));
  }, [persistHighlights, selectedHighlight]);
  const showColorPill = !!selectedHighlight || (pickingColor && !!selection.text);
  // The footer (and its blur) is only on screen while it has something to show.
  const showFooter =
    showColorPill ||
    !!selection.text ||
    selection.saving ||
    !!selection.feedback ||
    highlightFailed;

  const loadArticle = useCallback(async () => {
    setFailed(false);
    setLoading(true);
    try {
      if (loadContent) {
        const extraction = await loadContent();
        setBlocks(deduplicateArticleImages(extraction.blocks));
        setAuthor(extraction.author ?? '');
        setPublishedAt(extraction.publishedAt ?? '');
        setLoading(false);
        return;
      }
      const response = await fetch(article.url, {
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      });
      if (!response.ok) throw new Error('Could not load article');
      setHtml(await response.text());
    } catch {
      setFailed(true);
      setLoading(false);
    }
  }, [article.url, loadContent]);

  useEffect(() => {
    if (
      !visible ||
      failed ||
      (loadContent && blocks.length > 0) ||
      (article.readingContentVersion === 5 && blocks.length > 0) ||
      html ||
      loading
    )
      return;
    const timer = setTimeout(() => void loadArticle(), 0);
    return () => clearTimeout(timer);
  }, [
    article.readingContentVersion,
    blocks.length,
    failed,
    html,
    loadArticle,
    loadContent,
    loading,
    visible,
  ]);

  const handleExtracted = useCallback(
    async (extraction: ArticleReaderExtraction) => {
      const content = deduplicateArticleImages(extraction.blocks);
      setBlocks(content);
      if (extraction.author) setAuthor(extraction.author);
      if (extraction.publishedAt) setPublishedAt(extraction.publishedAt);
      setLoading(false);
      setHtml(null);
      try {
        await onSaveContent(content, {
          author: extraction.author || author || undefined,
          publishedAt: extraction.publishedAt || publishedAt || undefined,
        });
      } catch {
        // Keep the extracted text available for the current reading session.
      }
    },
    [author, onSaveContent, publishedAt]
  );
  const handleError = useCallback(async () => {
    setHtml(null);
    setLoading(false);
    setFailed(true);
  }, []);
  const handleOpenLink = useCallback(async (url: string) => {
    if (!/^https?:\/\//i.test(url)) return;
    await openExternalLink(url).catch(() => undefined);
  }, []);

  return (
    <ThemedModal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-gray2" style={{ backgroundColor: colors.gray2 }}>
        <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
          {visible && blocks.length > 0 ? (
            <ArticleReaderSurface
              ref={readerRef}
              dom={{
                style: { flex: 1, backgroundColor: colors.gray2 },
                containerStyle: { flex: 1, backgroundColor: colors.gray2 },
                contentInsetAdjustmentBehavior: 'never',
              }}
              title={article.title}
              metadata={[author.trim(), formatArticleDate(publishedAt, language), article.origin]
                .filter(Boolean)
                .join(' · ')}
              blocks={blocks}
              highlights={anchoredHighlights}
              isDark={isDark}
              preferences={readerPreferences}
              colors={colors}
              bottomPadding={Math.max(insets.bottom, 24) + 96}
              topPadding={insets.top + READER_HEADER_HEIGHT}
              onOpenLink={handleOpenLink}
              onSaveSelection={onSaveSelection}
              onCreateHighlight={handleCreateHighlight}
              onSelectionStateChange={handleSelectionStateChange}
            />
          ) : (
            <ScrollView
              contentContainerStyle={{
                flexGrow: 1,
                paddingHorizontal: 24,
                paddingTop: insets.top + READER_HEADER_HEIGHT + 30,
                paddingBottom: Math.max(insets.bottom, 24) + 96,
              }}
            >
              <View className="mb-8 pr-12">
                <Text
                  selectable
                  className="font-serif text-gray11"
                  style={{
                    fontSize: Math.round(38 * (readerPreferences.fontSize / 20)),
                    lineHeight: Math.round(
                      38 *
                        (readerPreferences.fontSize / 20) *
                        (readerPreferences.lineHeight === 'compact'
                          ? 1.25
                          : readerPreferences.lineHeight === 'wide'
                            ? 1.45
                            : 1.35)
                    ),
                    fontFamily:
                      readerPreferences.fontFamily === 'sans'
                        ? 'InstrumentSans_400Regular'
                        : 'Georgia',
                  }}
                  accessibilityRole="header"
                >
                  {article.title}
                </Text>
                <Text selectable className="font-sans-semibold text-base leading-6 text-gray7 mt-5">
                  {[author.trim(), formatArticleDate(publishedAt, language), article.origin]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>

              {loading && blocks.length === 0 ? (
                <View className="flex-1 items-center justify-center gap-3 px-8">
                  <ActivityIndicator color={colors.gray9} />
                  <Text className="font-sans text-gray7">
                    <LocalizedText>Extracting article…</LocalizedText>
                  </Text>
                </View>
              ) : failed && blocks.length === 0 ? (
                <View className="flex-1 items-center justify-center gap-4 px-8">
                  <Text className="font-sans text-center text-gray7">
                    <LocalizedText>
                      Could not extract this article. Check your connection and try again.
                    </LocalizedText>
                  </Text>
                  <Pressable
                    onPress={() => void loadArticle()}
                    className="flex-row items-center gap-2 rounded-full bg-gray4 px-4 py-3"
                  >
                    <RotateCw size={16} color={colors.gray13} />
                    <Text className="font-sans-medium text-gray13">
                      <LocalizedText>Try again</LocalizedText>
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </ScrollView>
          )}
        </BlurTargetView>
        <ProgressiveBlur
          edge="top"
          height={insets.top + READER_HEADER_HEIGHT + 28}
          intensity={55}
          darkLayerOpacity={0.9}
          blurTarget={blurTargetRef}
        />
        {showFooter && (
          <ProgressiveBlur
            edge="bottom"
            height={110}
            intensity={55}
            darkLayerOpacity={0.9}
            blurTarget={blurTargetRef}
          />
        )}
        {showFooter && (
          <View
            testID="reader-footer-actions"
            pointerEvents="box-none"
            onPointerDown={(event) => {
              // On web the shared Button must not collapse the DOM selection on focus.
              if (Platform.OS === 'web') event.preventDefault();
            }}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: Math.max(insets.bottom, 16) + 12,
              zIndex: 25,
              alignItems: 'center',
              gap: 12,
            }}
          >
            {showColorPill && (
              <HighlightColorPill
                selected={selectedHighlight?.color ?? readerPreferences.highlightColor}
                onSelect={handlePickColor}
                onRemove={selectedHighlight ? handleRemoveHighlight : undefined}
              />
            )}
            {highlightFailed && !selection.feedback && (
              <View
                className="overflow-hidden rounded-xl px-3 py-2"
                style={{ backgroundColor: colorWithAlpha(colors.gray2, '33') }}
              >
                <BlurView
                  intensity={48}
                  tint={isDark ? 'dark' : 'light'}
                  pointerEvents="none"
                  style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
                />
                <Text accessibilityRole="alert" className="shrink font-sans text-gray13">
                  {translate('Could not save highlight. Please try again.')}
                </Text>
              </View>
            )}
            {selection.feedback && (
              <View
                className="flex-row items-center gap-2 overflow-hidden rounded-xl px-3 py-2"
                style={{ backgroundColor: colorWithAlpha(colors.gray2, '33') }}
              >
                <BlurView
                  intensity={48}
                  tint={isDark ? 'dark' : 'light'}
                  pointerEvents="none"
                  style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
                />
                {selection.feedback === 'saved' && (
                  <Check size={16} color={colors.gray13} accessible={false} />
                )}
                <Text
                  accessibilityRole={selection.feedback === 'error' ? 'alert' : undefined}
                  accessibilityLiveRegion="polite"
                  className="shrink font-sans text-gray13"
                >
                  {translate(
                    selection.feedback === 'error'
                      ? 'Could not save note. Please try again.'
                      : 'Note saved'
                  )}
                </Text>
              </View>
            )}
            {(selection.text || selection.saving) && (
              <View className="flex-row gap-2">
                <Button
                  size="medium"
                  variant="primary"
                  accessibilityLabel={translate(selection.saving ? 'Saving…' : 'Save as note')}
                  text={translate(selection.saving ? 'Saving…' : 'Save as note')}
                  icon={<FilePlus size={22} />}
                  disabled={selection.saving}
                  onPress={() => readerRef.current?.save()}
                />
                {!selectedHighlight && !selection.saving && (
                  <Button
                    size="medium"
                    accessibilityLabel={translate('Highlight')}
                    text={translate('Highlight')}
                    icon={<Highlighter size={22} />}
                    selected={pickingColor}
                    onPress={() => setPickingColor((open) => !open)}
                  />
                )}
              </View>
            )}
          </View>
        )}
        <View
          testID="reader-header"
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: insets.top + 8,
            left: 20,
            right: 20,
            height: 44,
            zIndex: 50,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Button
            size="small"
            accessibilityLabel={translate('Back to card')}
            onPress={onClose}
            icon={<ArrowLeft size={20} />}
          />
          <Text
            numberOfLines={1}
            accessibilityRole="header"
            className="flex-1 px-3 text-center font-sans-semibold text-base text-gray11"
          >
            {translate('Reading mode')}
          </Text>
          <Button
            size="small"
            accessibilityLabel={translate(
              settingsOpen ? 'Close reading appearance settings' : 'Reading appearance settings'
            )}
            selected={settingsOpen}
            onPress={() => setSettingsOpen((open) => !open)}
            icon={<Sliders2Horizontal size={20} />}
          />
        </View>
        {settingsOpen && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={translate('Dismiss reading appearance settings')}
            onPress={() => setSettingsOpen(false)}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 30 }}
          />
        )}
        {settingsOpen && (
          <View
            accessibilityLabel={translate('Reading appearance')}
            className="absolute right-5 z-40 overflow-hidden rounded-3xl border border-gray5 p-5 shadow-lg"
            style={{
              width: Math.min(windowWidth - 40, 360),
              top: insets.top + READER_HEADER_HEIGHT + 8,
              elevation: 8,
              backgroundColor: colorWithAlpha(colors.gray3, '77'),
            }}
          >
            <BlurView
              intensity={75}
              tint={isDark ? 'dark' : 'light'}
              pointerEvents="none"
              style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
            />
            <Text className="mb-5 font-sans-semibold text-gray11">
              <LocalizedText>Reading appearance</LocalizedText>
            </Text>
            <View className="mb-5">
              <Text className="mb-3 font-sans text-gray7">
                <LocalizedText>Font size</LocalizedText>
              </Text>
              <View className="flex-row items-center gap-3 self-start">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={translate('Decrease font size')}
                  disabled={readerPreferences.fontSize <= 16}
                  onPress={() =>
                    updateReaderPreferences({
                      fontSize: Math.max(16, readerPreferences.fontSize - 2),
                    })
                  }
                  className="rounded-full border border-gray5 p-2 disabled:opacity-40"
                >
                  <Minus size={16} color={colors.gray13} />
                </Pressable>
                <Text
                  accessibilityLiveRegion="polite"
                  className="min-w-8 text-center font-sans-medium text-gray13"
                >
                  {readerPreferences.fontSize}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={translate('Increase font size')}
                  disabled={readerPreferences.fontSize >= 30}
                  onPress={() =>
                    updateReaderPreferences({
                      fontSize: Math.min(30, readerPreferences.fontSize + 2),
                    })
                  }
                  className="rounded-full border border-gray5 p-2 disabled:opacity-40"
                >
                  <Plus size={16} color={colors.gray13} />
                </Pressable>
              </View>
            </View>
            <Text className="mb-3 font-sans text-gray7">
              <LocalizedText>Font family</LocalizedText>
            </Text>
            <View className="mb-5 flex-row gap-2">
              {(['serif', 'sans'] as const).map((fontFamily) => (
                <Pressable
                  key={fontFamily}
                  accessibilityRole="button"
                  accessibilityState={{ selected: readerPreferences.fontFamily === fontFamily }}
                  onPress={() => updateReaderPreferences({ fontFamily })}
                  className={`flex-1 items-center rounded-full px-4 py-3 ${readerPreferences.fontFamily === fontFamily ? '' : 'border border-gray5'}`}
                  style={
                    readerPreferences.fontFamily === fontFamily
                      ? { backgroundColor: colors.gray13 }
                      : undefined
                  }
                >
                  <Text
                    className="font-sans-medium"
                    style={{
                      color:
                        readerPreferences.fontFamily === fontFamily ? colors.gray1 : colors.gray13,
                    }}
                  >
                    <LocalizedText>{fontFamily === 'serif' ? 'Serif' : 'Sans serif'}</LocalizedText>
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text className="mb-3 font-sans text-gray7">
              <LocalizedText>Line spacing</LocalizedText>
            </Text>
            <View className="flex-row gap-2">
              {(['compact', 'normal', 'wide'] as const).map((lineHeight) => (
                <Pressable
                  key={lineHeight}
                  accessibilityRole="button"
                  accessibilityState={{ selected: readerPreferences.lineHeight === lineHeight }}
                  onPress={() => updateReaderPreferences({ lineHeight })}
                  className={`flex-1 items-center rounded-full px-3 py-3 ${readerPreferences.lineHeight === lineHeight ? '' : 'border border-gray5'}`}
                  style={
                    readerPreferences.lineHeight === lineHeight
                      ? { backgroundColor: colors.gray13 }
                      : undefined
                  }
                >
                  <Text
                    className="font-sans-medium"
                    style={{
                      color:
                        readerPreferences.lineHeight === lineHeight ? colors.gray1 : colors.gray13,
                    }}
                  >
                    <LocalizedText>
                      {lineHeight === 'compact'
                        ? 'Compact'
                        : lineHeight === 'normal'
                          ? 'Normal'
                          : 'Wide'}
                    </LocalizedText>
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {html && (
          <ArticleReaderDOM
            dom={{
              containerStyle: {
                position: 'absolute',
                top: 0,
                left: 0,
                width: 2,
                height: 2,
                opacity: 0,
              },
              style: { width: 2, height: 2, opacity: 0 },
            }}
            html={html}
            url={article.url}
            onExtracted={handleExtracted}
            onError={handleError}
          />
        )}
      </View>
    </ThemedModal>
  );
}
