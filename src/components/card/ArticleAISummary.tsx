import { assertRequestActive } from '@/lib/cancellation';
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import { Button } from '@/components/Button';
import { LocalizedText } from '@/components/LocalizedText';
import { useLibrary } from '@/hooks/useLibrary';
import { translate, useLocalization } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';
import { articleContentId, articleSummaryText } from '@/lib/library/articleSummary';
import type { ArticleItem } from '@/lib/library/types';
import { getSummaryBackend, requestArticleSummary } from '@/lib/ai/articleSummary';
import { getTagAIRevision, subscribeTagAISettings } from '@/lib/ai/tagSettings';
import { localModelManager } from '@/lib/ai/localModelManager';
import { localLlamaEngine } from '@/lib/ai/localLlamaEngine';
import type { ArticleReaderExtraction } from './ArticleReaderDOM.dom';

type Props = {
  article: ArticleItem;
  libraryKey: string;
  loadContent: (signal?: AbortSignal) => Promise<ArticleReaderExtraction>;
};
const subscribeLocalAvailability = (listener: () => void) =>
  localModelManager.subscribeProgress(listener);
const localIsAvailable = () => localLlamaEngine.isAvailable();

export function ArticleAISummary({ article, libraryKey, loadContent }: Props) {
  const { language } = useLocalization();
  const { colors } = useAppTheme();
  const { state, updateItem } = useLibrary();
  const revision = useSyncExternalStore(subscribeTagAISettings, getTagAIRevision, () => 0);
  const localAvailable = useSyncExternalStore(
    subscribeLocalAvailability,
    localIsAvailable,
    () => false
  );
  const latest = useRef({ state, article, updateItem, libraryKey });
  useLayoutEffect(() => {
    latest.current = { state, article, updateItem, libraryKey };
  }, [state, article, updateItem, libraryKey]);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const contentId = useMemo(() => {
    return article.readingContent
      ? articleContentId(articleSummaryText(article.readingContent))
      : undefined;
  }, [article.readingContent]);
  const summary = article.aiSummary;
  const validSummary =
    summary?.language === language && (!contentId || summary.contentId === contentId)
      ? summary
      : undefined;

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      const { signal } = controller;
      const unsubscribe = subscribeTagAISettings(() => controller.abort());
      setStatus('idle');
      if (!validSummary) {
        void (async () => {
          const backend = await getSummaryBackend();
          assertRequestActive(signal);
          if (!backend) return;
          setStatus('loading');
          const extraction = await loadContent(signal);
          assertRequestActive(signal);
          const input = articleSummaryText(extraction.blocks);
          const result = await requestArticleSummary(
            JSON.stringify([libraryKey, article.id, contentId, revision, localAvailable, attempt]),
            input,
            language,
            backend,
            signal
          );
          assertRequestActive(signal);
          const current = latest.current;
          const item =
            current.state.status === 'ready'
              ? current.state.result.items.find((entry) => entry.id === article.id)
              : undefined;
          if (
            current.libraryKey !== libraryKey ||
            item?.type !== 'article' ||
            item.url !== article.url ||
            articleContentId(articleSummaryText(item.readingContent)) !== result.contentId
          )
            throw new Error('Article changed or removed');
          await current.updateItem(
            article.id,
            { aiSummary: result },
            {
              signal,
              article: { url: article.url, contentId: result.contentId },
            }
          );
          if (!signal.aborted) setStatus('idle');
        })().catch(() => {
          if (!signal.aborted) setStatus('error');
        });
      }
      return () => {
        unsubscribe();
        controller.abort();
      };
    }, [
      article.id,
      article.url,
      libraryKey,
      contentId,
      language,
      revision,
      localAvailable,
      attempt,
      loadContent,
      validSummary,
    ])
  );

  if (!validSummary && status === 'idle') return null;
  return (
    <View testID="article-ai-summary" className="py-6 px-6 border-b border-theme-raised gap-5">
      <View className="flex-row items-center gap-2">
        <Sparkles size={16} color={colors.heading} />
        <Text
          accessibilityRole="header"
          className="font-sans-semibold text-sm tracking-wider uppercase text-theme-heading"
        >
          <LocalizedText>AI summary</LocalizedText>
        </Text>
      </View>
      {validSummary ? (
        validSummary.points.map((point, index) => (
          <View key={index} className="flex-row gap-3">
            <Text className="text-theme-secondary">•</Text>
            <Text selectable className="flex-1 font-sans text-base leading-6 text-theme-foreground">
              {point}
            </Text>
          </View>
        ))
      ) : status === 'loading' ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-center gap-3">
          <ActivityIndicator color={colors.secondary} />
          <Text className="font-sans text-theme-secondary">
            <LocalizedText>Preparing AI summary…</LocalizedText>
          </Text>
        </View>
      ) : (
        <View accessibilityLiveRegion="polite" className="gap-3 items-start">
          <Text className="font-sans text-theme-secondary">
            <LocalizedText>
              Could not prepare or save the AI summary. Check your connection and AI settings.
            </LocalizedText>
          </Text>
          <Button
            size="small"
            variant="secondary"
            accessibilityLabel={translate('Try again')}
            text={translate('Try again')}
            onPress={() => setAttempt((value) => value + 1)}
          />
        </View>
      )}
    </View>
  );
}
