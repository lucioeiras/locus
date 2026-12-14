import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Text } from 'react-native';
import { Sparkles } from '@keyline-icons/react-native/icons/sparkles';
import { useLocalization } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';
import type { TagGenerationStatus } from '@/lib/ai/externalTags';
import { TAG_FAILURE_MESSAGES } from '@/lib/ai/tagErrors';

export function AutoTagStatus({ status }: { status: TagGenerationStatus }) {
  const { t } = useLocalization();
  const { colors } = useAppTheme();
  const [progress] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(true);
  const busy = status === 'waiting' || status === 'generating';
  useEffect(() => {
    if (!busy) return;
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      changed = true;
      setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (active && !changed) setReduceMotion(enabled);
      },
      () => {}
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, [busy]);
  useEffect(() => {
    if (!busy || reduceMotion) {
      progress.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1800,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      })
    );
    animation.start();
    return () => animation.stop();
  }, [busy, reduceMotion, progress]);
  if (status === 'idle') return null;
  if (status === 'waiting' || status === 'generating')
    return (
      <Animated.View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('Generating tags...')}
        accessibilityState={{ busy: true }}
        pointerEvents="none"
        className="max-w-full flex-row items-center gap-2 rounded-full bg-gray7/15 px-3 py-1"
        style={{
          opacity: reduceMotion
            ? 1
            : progress.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0.6, 1, 0.6],
              }),
        }}
      >
        <Sparkles size={12} color={colors.purple1} strokeWidth={2} />
        <Text className="shrink font-sans-medium text-base text-purple1">
          {t('Generating tags...')}
        </Text>
      </Animated.View>
    );
  return (
    <Text accessibilityLiveRegion="polite" className="font-sans text-xs text-gray7">
      {`${t(TAG_FAILURE_MESSAGES[status])} ${t('Using local tags.')}`}
    </Text>
  );
}
