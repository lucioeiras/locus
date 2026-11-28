import { Button } from '@/components/Button';
import { translate, useLocalization } from '@/lib/i18n';
import { getCompletionTimeline, parseDayKey, type TrackableType } from '@/lib/library/activity';
import { getRelatedCardTitle } from '@/lib/library/related';
import type { LibraryItem } from '@/lib/library/types';
import { useAppTheme } from '@/lib/theme';
import { router } from 'expo-router';
import { Star } from 'lucide-react-native';
import {
  Fragment,
  forwardRef,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, Text, View } from 'react-native';
import { CompletionCover, getArtwork } from './CompletionChart';
import { CompletionTypeFilters } from './CompletionTypeFilters';

const COMPLETION_TYPE_LABELS: Record<TrackableType, string> = {
  book: 'Book',
  movie: 'Movie',
  tvshow: 'TV Show',
  game: 'Game',
  article: 'Article',
  youtube: 'YouTube',
};

const STICKY_MONTH_HEIGHT = 44;

function formatMonthLabel(day: string, locale: string) {
  const month = parseDayKey(day)!.toLocaleDateString(locale, {
    month: 'long',
    year: 'numeric',
  });
  return month.charAt(0).toLocaleUpperCase(locale) + month.slice(1);
}

export function getStickyMonthLabel(
  headers: readonly { label: string; y: number }[],
  scrollY: number,
  stickyHeight = STICKY_MONTH_HEIGHT
): string | null {
  if (headers.length === 0 || scrollY + stickyHeight < headers[0].y) return null;

  let activeLabel = headers[0].label;
  for (const header of headers.slice(1)) {
    if (header.y > scrollY + stickyHeight) break;
    activeLabel = header.label;
  }
  return activeLabel;
}

export type CompletionTimelineHandle = {
  updateScrollY: (scrollY: number, stickyHeaderHeight: number) => void;
  selectType: (type: TrackableType | null) => void;
};

type CompletionTimelineProps = {
  items: LibraryItem[];
  selectedType?: TrackableType | null;
  onSelectedTypeChange?: (type: TrackableType | null) => void;
  onStickyMonthChange?: (label: string | null) => void;
  onStickyVisibilityChange?: (visible: boolean) => void;
};

const NOOP_STICKY_MONTH_CHANGE = () => {};
const NOOP_STICKY_VISIBILITY_CHANGE = () => {};

export function CompletionTimelineHeader({
  selectedType,
  onSelect,
}: {
  selectedType: TrackableType | null;
  onSelect: (type: TrackableType | null) => void;
}) {
  useLocalization();
  return (
    <>
      <Text className="px-8 font-sans-semibold text-sm uppercase tracking-wider text-gray11">
        {translate('Completion history')}
      </Text>
      <View className="my-4 pl-7">
        <CompletionTypeFilters iconOnly selectedType={selectedType} onSelect={onSelect} />
      </View>
    </>
  );
}

export const CompletionTimeline = forwardRef<CompletionTimelineHandle, CompletionTimelineProps>(
  function CompletionTimeline(
    {
      items,
      selectedType,
      onSelectedTypeChange,
      onStickyMonthChange = NOOP_STICKY_MONTH_CHANGE,
      onStickyVisibilityChange = NOOP_STICKY_VISIBILITY_CHANGE,
    },
    ref
  ) {
    const { language } = useLocalization();
    const locale = language === 'pt' ? 'pt-BR' : 'en-US';
    const [localType, setLocalType] = useState<TrackableType | null>(null);
    const type = selectedType === undefined ? localType : selectedType;
    const [limit, setLimit] = useState(30);
    const entries = useMemo(() => getCompletionTimeline(items, type), [items, type]);
    const visible = useMemo(() => entries.slice(0, limit), [entries, limit]);
    const visibleMonthKeys = useMemo(
      () => [...new Set(visible.map((entry) => entry.day?.slice(0, 7) ?? 'undated'))],
      [visible]
    );
    const timelineTop = useRef(0);
    const timelineHeaderTop = useRef(0);
    const contentTop = useRef(0);
    const scrollOffset = useRef(0);
    const stickyHeaderHeight = useRef(0);
    const monthHeaders = useRef(new Map<string, { label: string; y: number }>());
    const activeLabel = useRef<string | null>(null);
    const isSticky = useRef(false);

    const handleTypeSelect = useCallback(
      (next: TrackableType | null) => {
        setLocalType(next);
        onSelectedTypeChange?.(next);
        setLimit(30);
        monthHeaders.current.clear();
        activeLabel.current = null;
        onStickyMonthChange(null);
      },
      [onSelectedTypeChange, onStickyMonthChange]
    );

    const updateScrollY = useCallback(
      (scrollY: number, stickyHeight: number) => {
        scrollOffset.current = scrollY;
        const shouldStick = scrollY >= timelineTop.current + timelineHeaderTop.current;
        stickyHeaderHeight.current = shouldStick ? stickyHeight : 0;
        if (shouldStick !== isSticky.current) {
          isSticky.current = shouldStick;
          onStickyVisibilityChange(shouldStick);
        }
        const headers = visibleMonthKeys
          .map((key) => monthHeaders.current.get(key))
          .filter((header): header is { label: string; y: number } => !!header)
          .map(({ label, y }) => ({ label, y: timelineTop.current + contentTop.current + y }))
          .sort((a, b) => a.y - b.y);
        const nextLabel = shouldStick ? getStickyMonthLabel(headers, scrollY, stickyHeight) : null;
        if (nextLabel !== activeLabel.current) {
          activeLabel.current = nextLabel;
          onStickyMonthChange(nextLabel);
        }
      },
      [onStickyMonthChange, onStickyVisibilityChange, visibleMonthKeys]
    );

    useImperativeHandle(ref, () => ({ updateScrollY, selectType: handleTypeSelect }), [
      handleTypeSelect,
      updateScrollY,
    ]);
    return (
      <View
        className="border-t border-gray4 py-6"
        onLayout={(event) => {
          timelineTop.current = event.nativeEvent.layout.y;
          updateScrollY(scrollOffset.current, stickyHeaderHeight.current);
        }}
      >
        <View
          onLayout={(event) => {
            timelineHeaderTop.current = event.nativeEvent.layout.y;
            updateScrollY(scrollOffset.current, stickyHeaderHeight.current);
          }}
        >
          <CompletionTimelineHeader selectedType={type} onSelect={handleTypeSelect} />
        </View>
        <View
          className="px-8"
          onLayout={(event) => {
            contentTop.current = event.nativeEvent.layout.y;
            updateScrollY(scrollOffset.current, stickyHeaderHeight.current);
          }}
        >
          {visible.map((entry, index) => {
            const title = getRelatedCardTitle(entry.item);
            const month = entry.day?.slice(0, 7) ?? null;
            const previousMonth = visible[index - 1]?.day?.slice(0, 7) ?? null;
            const monthKey = month ?? 'undated';
            return (
              <Fragment key={entry.id}>
                {(index === 0 || previousMonth !== month) && (
                  <View
                    testID={`completion-month-header-${monthKey}`}
                    className="-mx-8 mb-3 mt-4 bg-gray3 px-8 py-3"
                    onLayout={(event) => {
                      const label = entry.day
                        ? formatMonthLabel(entry.day, locale)
                        : translate('Undated');
                      monthHeaders.current.set(monthKey, { label, y: event.nativeEvent.layout.y });
                      updateScrollY(scrollOffset.current, stickyHeaderHeight.current);
                    }}
                  >
                    <Text className="font-sans-semibold text-sm text-gray9">
                      {entry.day ? formatMonthLabel(entry.day, locale) : translate('Undated')}
                    </Text>
                  </View>
                )}
                <View testID={`timeline-entry-${entry.id}`} className="flex-row gap-4 py-4">
                  <View
                    accessibilityLabel={
                      entry.day
                        ? parseDayKey(entry.day)!.toLocaleDateString(locale)
                        : translate('Undated')
                    }
                    className="h-10 w-10 items-center justify-center rounded-full bg-gray3"
                  >
                    <Text className="font-sans-medium text-base text-gray6">
                      {entry.day ? parseDayKey(entry.day)!.getDate() : '—'}
                    </Text>
                  </View>
                  <CompletionCover item={entry.item} artwork={getArtwork(entry.item)} />
                  <View className="min-w-0 flex-1 gap-3">
                    <View className="gap-1">
                      <Text className="font-sans text-xs text-gray7">
                        {translate(COMPLETION_TYPE_LABELS[entry.item.type as TrackableType])}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={translate('Open %{title}', { title })}
                        onPress={() =>
                          router.push({ pathname: '/card/[id]', params: { id: entry.item.id } })
                        }
                      >
                        <Text className="font-sans-semibold text-base text-gray13">{title}</Text>
                        {entry.seasonNumber !== undefined && (
                          <Text className="font-sans text-sm text-gray9">
                            {translate('Season %{number}', { number: entry.seasonNumber })}
                            {entry.seasonName ? ` · ${entry.seasonName}` : ''}
                          </Text>
                        )}
                      </Pressable>
                    </View>
                    {entry.rating !== undefined && <ReviewStars rating={entry.rating} />}
                    {!!entry.comments?.trim() && (
                      <Text className="font-sans text-base leading-relaxed text-gray10">
                        {entry.comments}
                      </Text>
                    )}
                  </View>
                </View>
              </Fragment>
            );
          })}
          {entries.length === 0 && (
            <Text className="font-sans text-sm text-gray7">
              {translate('No completions recorded for this selection.')}
            </Text>
          )}
          {entries.length > limit && (
            <Button
              text={translate('Show more')}
              accessibilityLabel={translate('Show more')}
              onPress={() => setLimit((value) => value + 30)}
            />
          )}
        </View>
      </View>
    );
  }
);

function ReviewStars({ rating }: { rating: number }) {
  const { colors } = useAppTheme();
  const count = Math.max(5, Math.min(7, Math.ceil(rating)));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={translate('%{rating} out of %{count} stars', { rating, count })}
      className="flex-row gap-0.5"
    >
      {Array.from({ length: count }, (_, index) => {
        const width = Math.max(0, Math.min(1, rating - index)) * 16;
        return (
          <View
            key={index}
            style={{ width: 16, height: 16 }}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            <Star size={16} color={colors.gray6} fill={colors.gray6} strokeWidth={1.5} />
            {width > 0 && (
              <View style={{ position: 'absolute', width, height: 16, overflow: 'hidden' }}>
                <Star size={16} color={colors.gray13} fill={colors.gray13} strokeWidth={1.5} />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
