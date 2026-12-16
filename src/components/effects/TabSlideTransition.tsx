import { useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useEffect } from 'react';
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
export const TAB_SLIDE_DURATION = 340;
/**
 * Parked tabs fade to this, not 0: UIKit skips the Liquid Glass effect on views
 * whose effective opacity is ≤ 0.02 and never reinstalls it (see expo-glass-effect
 * GlassView.swift), so glass buttons in a parked tab would lose their glass.
 */
export const TAB_PARKED_OPACITY = 0.05;

let lastFocusedTab: TabName | null = null;
const focusListeners = new Set<(focused: TabName) => void>();

/** Test helper: forget which tab was focused last. */
export function resetTabSlideTransition() {
  lastFocusedTab = null;
  focusListeners.clear();
}

/** Side a hidden tab waits on: right of the focused tab → +distance, left → −distance. */
export function restingOffset(tab: TabName, focused: TabName) {
  return TAB_ORDER.indexOf(tab) > TAB_ORDER.indexOf(focused)
    ? TAB_SLIDE_DISTANCE
    : -TAB_SLIDE_DISTANCE;
}

/**
 * Records that `tab` gained focus and tells the other tabs. Returns the slide's
 * starting offset: positive (from the right) when moving to a tab further
 * right, negative when moving left, 0 on first mount or when focus comes back
 * to the same tab (e.g. after closing a card), so only real tab switches animate.
 */
export function takeTabSlideOffset(tab: TabName) {
  const previous = lastFocusedTab;
  lastFocusedTab = tab;
  focusListeners.forEach((listener) => listener(tab));
  if (previous === null || previous === tab) return 0;
  return restingOffset(tab, previous);
}

/**
 * Soft slide + fade of the incoming tab screen. The native tab bar swaps
 * screens before JS hears about it, so a screen can't be moved into place at
 * focus time without flashing at rest first (which read as a wobble). Instead,
 * whenever a tab gains focus every other mounted tab parks itself, hidden and
 * offset toward its side; when one of them is picked it is already parked and
 * only slides in. A tab mounting for the first time starts parked.
 */
export function TabSlideTransition({ tab, children }: { tab: TabName; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const startsParked = !reduceMotion && lastFocusedTab !== null && lastFocusedTab !== tab;
  const translateX = useSharedValue(startsParked ? restingOffset(tab, lastFocusedTab!) : 0);
  const opacity = useSharedValue(startsParked ? TAB_PARKED_OPACITY : 1);

  useEffect(() => {
    if (reduceMotion) return;
    const park = (focused: TabName) => {
      if (focused === tab) return;
      translateX.set(restingOffset(tab, focused));
      opacity.set(TAB_PARKED_OPACITY);
    };
    focusListeners.add(park);
    return () => {
      focusListeners.delete(park);
    };
  }, [tab, reduceMotion, translateX, opacity]);

  useFocusEffect(
    useCallback(() => {
      takeTabSlideOffset(tab);
      if (reduceMotion) {
        translateX.set(0);
        opacity.set(1);
        return;
      }
      // Long, soft ease-out; from wherever the tab is parked (or at rest).
      const config = { duration: TAB_SLIDE_DURATION, easing: Easing.bezier(0.22, 1, 0.36, 1) };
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
