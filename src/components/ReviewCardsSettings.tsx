import { router } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { RefreshCw, X } from 'lucide-react-native';
import { Button } from './Button';
import { useLibraryData } from '@/hooks/useLibrary';
import { useAppTheme } from '@/lib/theme';
import { TAG_FAILURE_MESSAGES } from '@/lib/ai/tagErrors';
import type { CardReviewWait } from '@/lib/ai/reviewRateLimit';
import { useLocalization } from '@/lib/i18n';
import { getSourceId } from '@/lib/library/storage';
import {
  reviewCards,
  type CardReviewProgress,
  type CardReviewResult,
  type CardReviewFailure,
} from '@/lib/ai/reviewCards';
import {
  loadTagAISettings,
  subscribeTagAISettings,
  type TagAISettings,
} from '@/lib/ai/tagSettings';

export function ReviewCardsSettings({
  mode,
  localReady,
}: {
  mode: TagAISettings['mode'];
  localReady: boolean;
}) {
  const { t } = useLocalization();
  const { colors } = useAppTheme();
  const { source, state, getTags, updateItems } = useLibraryData();
  const sourceId = getSourceId(source);
  const latest = useRef({ state, sourceId });
  const mounted = useRef(false);
  const run = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [waiting, setWaiting] = useState<CardReviewWait | null>(null);
  const [progress, setProgress] = useState<CardReviewProgress | null>(null);
  const [result, setResult] = useState<CardReviewResult | null>(null);
  const [error, setError] = useState('');
  const [failures, setFailures] = useState<CardReviewFailure[]>([]);
  const [reviewSourceId, setReviewSourceId] = useState<string | null>(null);
  const [runTotal, setRunTotal] = useState(0);
  const [retryQueue, setRetryQueue] = useState<{
    sourceId: string;
    failed: string[];
    remaining: string[];
  } | null>(null);
  useLayoutEffect(() => {
    latest.current = { state, sourceId };
  }, [state, sourceId]);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      run.current?.abort();
    };
  }, []);
  useLayoutEffect(
    () => () => {
      run.current?.abort();
    },
    [sourceId, mode]
  );
  useEffect(
    () =>
      subscribeTagAISettings(() => {
        run.current?.abort();
      }),
    []
  );
  const cancel = useCallback(() => {
    run.current?.abort();
  }, []);
  const start = async () => {
    if (run.current || state.status !== 'ready' || !reviewItems.length || mode === 'off') return;
    const controller = new AbortController();
    run.current = controller;
    const snapshot = reviewItems;
    const carriedRemaining =
      retryingFailures && retryQueue?.sourceId === sourceId ? retryQueue.remaining : [];
    setRunTotal(snapshot.length);
    setReviewSourceId(sourceId);
    setRunning(true);
    setWaiting(null);
    setResult(null);
    setProgress(null);
    setError('');
    setFailures([]);
    let readingSettings = true;
    try {
      const ai = await loadTagAISettings();
      if (ai.mode === 'off' || controller.signal.aborted) return;
      readingSettings = false;
      const outcome = await reviewCards({
        items: snapshot,
        analyzeImages: mode === 'external',
        provider: ai.mode === 'external' ? ai.provider : undefined,
        existingTags: getTags().map((entry) => entry.tag),
        signal: controller.signal,
        getCurrentItem: (id) =>
          latest.current.sourceId === sourceId && latest.current.state.status === 'ready'
            ? latest.current.state.result.items.find((item) => item.id === id)
            : undefined,
        update: (item, updates) => updateItems([{ itemId: item.id, updates }]),
        onFailure: (failure) => {
          if (mounted.current && latest.current.sourceId === sourceId)
            setFailures((previous) => [...previous, failure].slice(0, 5));
        },
        onProgress: (next) => {
          if (mounted.current && latest.current.sourceId === sourceId) setProgress(next);
        },
        onWait: (next) => {
          if (mounted.current && latest.current.sourceId === sourceId) setWaiting(next);
        },
      });
      if (mounted.current && latest.current.sourceId === sourceId) {
        setResult(outcome);
        const unprocessed = outcome.remainingItemIds ?? [];
        const previousFailures = new Set(retryingFailures ? snapshot.map((item) => item.id) : []);
        setRetryQueue({
          sourceId,
          failed: [
            ...new Set([
              ...(outcome.failedItemIds ??
                outcome.failures?.map((failure) => failure.itemId) ??
                []),
              ...unprocessed.filter((id) => previousFailures.has(id)),
            ]),
          ],
          remaining: [
            ...new Set([
              ...carriedRemaining,
              ...unprocessed.filter((id) => !previousFailures.has(id)),
            ]),
          ],
        });
      }
    } catch {
      if (mounted.current && latest.current.sourceId === sourceId)
        setError(
          readingSettings
            ? TAG_FAILURE_MESSAGES.settings
            : 'Could not finish reviewing cards. Completed changes were kept.'
        );
    } finally {
      run.current = null;
      if (mounted.current) {
        setRunning(false);
        setWaiting(null);
      }
    }
  };
  if (mode === 'off') return null;
  const items = state.status === 'ready' ? state.result.items : [];
  const total = items.length;
  const queue = retryQueue?.sourceId === sourceId ? retryQueue : null;
  const failedIds = new Set(queue?.failed ?? []);
  const remainingIds = new Set(queue?.remaining ?? []);
  const failedItems = items.filter((item) => failedIds.has(item.id));
  const remainingItems = items.filter((item) => remainingIds.has(item.id));
  const retryingFailures = failedItems.length > 0;
  const continuingReview = !retryingFailures && remainingItems.length > 0;
  const reviewItems = retryingFailures ? failedItems : continuingReview ? remainingItems : items;
  const visibleProgress = reviewSourceId === sourceId ? progress : null;
  const visibleResult = reviewSourceId === sourceId ? result : null;
  const reviewProgress =
    visibleProgress ??
    (running && reviewSourceId === sourceId ? { completed: 0, total: runTotal } : null);
  const count = reviewItems.length;
  const label = retryingFailures
    ? count === 1
      ? 'Retry %{count} failed card'
      : 'Retry %{count} failed cards'
    : continuingReview
      ? count === 1
        ? 'Review %{count} remaining card'
        : 'Review %{count} remaining cards'
      : count === 1
        ? 'Review %{count} card'
        : 'Review %{count} cards';
  const reviewLabel = t(label, { count });
  const visibleFailures = reviewSourceId === sourceId ? (visibleResult?.failures ?? failures) : [];
  const failedCount = visibleResult?.failed ?? visibleProgress?.failed ?? 0;
  const canRun = state.status === 'ready' && count > 0 && (mode !== 'local' || localReady);
  return (
    <View className="gap-4 border-b border-theme-raised px-8 py-6">
      <View className="flex-row items-center gap-2">
        <RefreshCw size={16} color={colors.heading} />
        <Text className="font-sans-semibold text-sm uppercase tracking-wider text-theme-heading">
          {t('Review library tags')}
        </Text>
      </View>
      <Text className="font-sans text-base leading-relaxed text-theme-secondary">
        {t(
          'Review automatic tags for every card in this space, including archived cards. Manual tags are preserved. Cards that cannot be reviewed keep their existing tags.'
        )}
      </Text>
      {mode === 'external' && (
        <Text className="font-sans text-sm leading-relaxed text-theme-muted">
          {t(
            'Card text and selected images will be sent to your AI provider and may consume API credits.'
          )}
        </Text>
      )}
      {mode === 'local' && !localReady && (
        <Text className="font-sans text-sm text-theme-muted">
          {t('Download the local AI model above before reviewing cards.')}
        </Text>
      )}
      {state.status !== 'ready' && (
        <Text className="font-sans text-sm text-theme-muted">
          {t('Wait for the library to load before reviewing cards.')}
        </Text>
      )}
      {state.status === 'ready' && !total && (
        <Text className="font-sans text-sm text-theme-muted">{t('No cards to review.')}</Text>
      )}
      <View className="flex-row flex-wrap gap-3">
        <Button
          accessibilityLabel={running ? t('Cancel review') : reviewLabel}
          text={running ? t('Cancel review') : reviewLabel}
          size="small"
          icon={
            running ? (
              <X size={18} color={colors.foreground} />
            ) : (
              <RefreshCw size={18} color={colors.foreground} />
            )
          }
          disabled={!running && !canRun}
          onPress={running ? cancel : () => void start()}
        />
      </View>
      {reviewProgress && (
        <View className="gap-3">
          <View className="flex-row items-center gap-3">
            {running && (
              <ActivityIndicator accessibilityLabel={t('Reviewing cards')} color={colors.muted} />
            )}
            <View className="min-w-0 flex-1 gap-2" accessibilityLiveRegion="polite">
              <Text className="font-sans text-sm text-theme-secondary">
                {t('%{completed} of %{total} cards reviewed', {
                  completed: reviewProgress.completed,
                  total: reviewProgress.total,
                })}
              </Text>
              <View
                accessibilityRole="progressbar"
                accessibilityValue={{
                  min: 0,
                  max: Math.max(1, reviewProgress.total),
                  now: reviewProgress.completed,
                }}
                className="h-1.5 overflow-hidden rounded-full bg-theme-raised"
              >
                <View
                  className="h-full bg-blue-500"
                  style={{
                    width: `${reviewProgress.total ? (reviewProgress.completed / reviewProgress.total) * 100 : 0}%`,
                  }}
                />
              </View>
            </View>
          </View>
          {running && waiting && (
            <Text className="font-sans text-sm text-theme-secondary">
              {t(
                waiting.reason === 'rate-limit'
                  ? 'Temporary request limit. Retrying this card in %{seconds}s.'
                  : 'Spacing requests. Next card in %{seconds}s.',
                { seconds: waiting.seconds }
              )}
            </Text>
          )}
          {running && (
            <Text className="font-sans text-xs text-theme-muted">
              {t('Keep this screen open while the review runs.')}
            </Text>
          )}
        </View>
      )}
      {visibleResult && (
        <View accessibilityLiveRegion="polite" className="gap-2">
          <Text className="font-sans text-sm text-theme-secondary">
            {t('%{updated} updated · %{skipped} unchanged or skipped · %{failed} failed', {
              updated: visibleResult.updated,
              skipped: visibleResult.skipped,
              failed: visibleResult.failed,
            })}
          </Text>
          {visibleResult.cancelled && (
            <Text className="font-sans text-sm text-theme-muted">
              {t('Review cancelled. Completed changes were kept.')}
            </Text>
          )}
          {!!visibleResult.error && visibleFailures.length === 0 && (
            <Text className="font-sans text-sm text-theme-red">
              {t(
                TAG_FAILURE_MESSAGES[
                  visibleResult.error === 'idle' ||
                  visibleResult.error === 'waiting' ||
                  visibleResult.error === 'generating'
                    ? 'unknown'
                    : visibleResult.error
                ]
              )}
            </Text>
          )}
        </View>
      )}
      {visibleFailures.length > 0 && (
        <View accessibilityLiveRegion="polite" className="gap-3">
          <Text className="font-sans-semibold text-sm text-theme-foreground">
            {t('What went wrong')}
          </Text>
          {visibleFailures.map((failure, index) => (
            <View
              key={`${failure.itemId}-${index}`}
              className="gap-2 rounded-xl border border-theme-strongBorder px-3 py-3"
            >
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t('Open failed card %{number}', { number: failure.position })}
                onPress={() =>
                  router.push({ pathname: '/card/[id]', params: { id: failure.itemId } })
                }
                className="min-h-11 justify-center active:opacity-70"
              >
                <Text
                  numberOfLines={2}
                  className="font-sans-medium text-sm text-theme-blue underline"
                >
                  {t('Card %{number}: %{title}', {
                    number: failure.position,
                    title: failure.title || t('Untitled card'),
                  })}
                </Text>
              </Pressable>
              <Text className="font-sans text-sm leading-relaxed text-theme-secondary">
                {t(TAG_FAILURE_MESSAGES[failure.code])}
              </Text>
              {(failure.httpStatus || failure.providerCode || failure.parameter) && (
                <Text selectable className="font-sans text-xs text-theme-muted">
                  {[
                    failure.httpStatus ? `HTTP ${failure.httpStatus}` : '',
                    failure.providerCode,
                    failure.parameter ? t('Parameter: %{name}', { name: failure.parameter }) : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              )}
            </View>
          ))}
          {failedCount > visibleFailures.length && (
            <Text className="font-sans text-xs text-theme-muted">
              {t('Showing the first %{count} failures.', { count: visibleFailures.length })}
            </Text>
          )}
        </View>
      )}
      {!!error && reviewSourceId === sourceId && (
        <Text accessibilityLiveRegion="polite" className="font-sans text-sm text-theme-red">
          {t(error)}
        </Text>
      )}
    </View>
  );
}
