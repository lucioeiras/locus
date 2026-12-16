import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode, RefObject } from 'react';
import {
  Platform,
  type StyleProp,
  StyleSheet,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

/**
 * True on iOS 26+, where the system Liquid Glass material is available.
 * `isLiquidGlassAvailable` caches the native answer, so this is cheap to call.
 */
export function supportsLiquidGlass() {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

type GlassSurfaceProps = Omit<ViewProps, 'style' | 'children'> & {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Liquid Glass reacts to touches (scale/shine) — use on pressable surfaces. */
  interactive?: boolean;
  /** Tints the glass (e.g. a dark primary action). The fallback paints it solid. */
  tintColor?: string;
  /** Blur target for the Android/older-iOS fallback (see `BlurView.blurTarget`). */
  blurTarget?: RefObject<View | null>;
  /**
   * Fallback only: a more opaque backing for panels and toasts with text, which
   * would be hard to read on the light blur (Android has no blur without a target).
   */
  opaque?: boolean;
};

/**
 * Floating "glass" surface. Uses the native Liquid Glass material on iOS 26+
 * and falls back to a translucent blur with a hairline border elsewhere.
 * The surface is rounded as a pill; pass layout (padding, size) via `style`.
 */
export function GlassSurface({
  children,
  style,
  interactive,
  tintColor,
  blurTarget,
  opaque = false,
  ...viewProps
}: GlassSurfaceProps) {
  const { colors: themeColors, isDark } = useAppTheme();

  if (supportsLiquidGlass()) {
    return (
      <GlassView
        {...viewProps}
        glassEffectStyle="regular"
        colorScheme={isDark ? 'dark' : 'light'}
        isInteractive={interactive}
        tintColor={tintColor}
        style={[styles.pill, style]}
      >
        {children}
      </GlassView>
    );
  }

  if (tintColor) {
    return (
      <View {...viewProps} style={[styles.pill, { backgroundColor: tintColor }, style]}>
        {children}
      </View>
    );
  }

  return (
    <View
      {...viewProps}
      style={[
        styles.pill,
        styles.fallback,
        {
          backgroundColor: opaque
            ? colorWithAlpha(themeColors.gray3, 'E6')
            : colorWithAlpha(themeColors.gray2, '33'),
          borderColor: colorWithAlpha(themeColors.gray13, '26'),
        },
        style,
      ]}
    >
      <BlurView
        intensity={48}
        tint={isDark ? 'dark' : 'light'}
        blurTarget={blurTarget}
        blurMethod="dimezisBlurView"
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: 999,
  },
  fallback: {
    overflow: 'hidden',
    borderWidth: 1,
  },
});
