import { useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

/** Tab order in the tab bar; decides which side the new screen slides in from. */
export const TAB_ORDER = ['board', 'folders', 'review', 'profile'] as const;
export type TabName = (typeof TAB_ORDER)[number];

export const TAB_SLIDE_DISTANCE = 24;
export const TAB_SLIDE_DURATION = 380;

let lastFocusedTab: TabName | null = null;

/** Test helper: forget which tab was focused last. */
export function resetTabSlideTransition() {
  lastFocusedTab = null;
}

/**
 * Returns the slide's starting offset when `tab` gains focus: positive (from the
 * right) when moving to a tab further right, negative when moving left, 0 on
 * first mount or when focus comes back to the same tab (e.g. after closing a
 * card), so only real tab switches animate.
 */
export function takeTabSlideOffset(tab: TabName) {
  const previous = lastFocusedTab;
  lastFocusedTab = tab;
  if (previous === null || previous === tab) return 0;
  return TAB_ORDER.indexOf(tab) > TAB_ORDER.indexOf(previous)
    ? TAB_SLIDE_DISTANCE
    : -TAB_SLIDE_DISTANCE;
}

/**
 * Quick slide + fade of the incoming tab screen. The native tab bar swaps
 * screens instantly, so only the new screen animates.
 */
export function TabSlideTransition({ tab, children }: { tab: TabName; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);

  useFocusEffect(
    useCallback(() => {
      const offset = takeTabSlideOffset(tab);
      if (offset === 0 || reduceMotion) return;
      // Long, soft ease-out: a short, quick slide reads as the screen shaking.
      const config = { duration: TAB_SLIDE_DURATION, easing: Easing.bezier(0.22, 1, 0.36, 1) };
      translateX.set(offset);
      opacity.set(0);
      translateX.set(withTiming(0, config));
      opacity.set(withTiming(1, config));
    }, [tab, reduceMotion, translateX, opacity])
  );

  const style = useAnimatedStyle(() => ({
    flex: 1,
    opacity: opacity.get(),
    transform: [{ translateX: translateX.get() }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}
