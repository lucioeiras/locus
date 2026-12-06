import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
import MaskedView from '@react-native-masked-view/masked-view';
import { BlurView, type BlurTint } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactElement, RefObject } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type ProgressiveBlurProps = {
  edge?: 'top' | 'bottom';
  /**
   * Height of the progressive blur overlay in points.
   * @default 160
   */
  height?: number;
  /**
   * Blur intensity (1 to 100).
   * @default 100
   */
  intensity?: number;
  /**
   * Blur tint.
   * @default Current theme
   */
  tint?: BlurTint;
  /**
   * Maximum opacity of the theme gradient at the selected edge (0 to 1).
   * @default 0.85
   */
  darkLayerOpacity?: number;
  /**
   * Whether to add safe area bottom inset to the height.
   */
  includeBottomInset?: boolean;
  blurTarget?: RefObject<View | null>;
  style?: StyleProp<ViewStyle>;
};

const maskColors = [
  'rgba(0, 0, 0, 0)',
  'rgba(0, 0, 0, 0.05)',
  'rgba(0, 0, 0, 0.4)',
  'rgba(0, 0, 0, 0.6)',
  'rgba(0, 0, 0, 0.8)',
  'rgba(0, 0, 0, 1)',
] as const;
const maskLocations = [0, 0.2, 0.4, 0.6, 0.8, 1] as const;
const webMaskStops = maskColors
  .map((color, index) => `${color} ${maskLocations[index] * 100}%`)
  .join(', ');

export function ProgressiveBlur({
  edge = 'bottom',
  height = 160,
  intensity = 100,
  tint,
  darkLayerOpacity = 0.85,
  includeBottomInset = edge === 'bottom',
  blurTarget,
  style,
}: ProgressiveBlurProps): ReactElement {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const totalHeight = height + (includeBottomInset ? insets.bottom : 0);
  const maxDarkOpacity = Math.min(Math.max(darkLayerOpacity, 0), 1);
  const fadesDown = edge === 'top';
  const start = { x: 0.5, y: fadesDown ? 1 : 0 };
  const end = { x: 0.5, y: fadesDown ? 0 : 1 };
  const webMaskStyle: ViewStyle & { maskImage: string } = {
    maskImage: `linear-gradient(to ${edge}, ${webMaskStops})`,
  };
  const blur = (
    <BlurView
      blurTarget={blurTarget}
      blurMethod={blurTarget ? 'dimezisBlurViewSdk31Plus' : undefined}
      intensity={intensity}
      tint={tint ?? (isDark ? 'dark' : 'light')}
      style={[StyleSheet.absoluteFill, Platform.OS === 'web' && webMaskStyle]}
    />
  );

  return (
    <View
      pointerEvents="none"
      aria-hidden={true}
      style={[styles.container, { [edge]: 0, height: totalHeight }, style]}
    >
      {Platform.OS === 'web' ? (
        blur
      ) : (
        <MaskedView
          style={StyleSheet.absoluteFill}
          maskElement={
            <LinearGradient
              colors={maskColors}
              locations={maskLocations}
              start={start}
              end={end}
              style={StyleSheet.absoluteFill}
            />
          }
        >
          {blur}
        </MaskedView>
      )}

      {maxDarkOpacity > 0 && (
        <LinearGradient
          colors={[
            colorWithAlpha(colors.gray2, '00'),
            colorWithAlpha(
              colors.gray2,
              Math.round(maxDarkOpacity * 0.4 * 255)
                .toString(16)
                .padStart(2, '0')
            ),
            colorWithAlpha(
              colors.gray2,
              Math.round(maxDarkOpacity * 0.6 * 255)
                .toString(16)
                .padStart(2, '0')
            ),
            colorWithAlpha(
              colors.gray2,
              Math.round(maxDarkOpacity * 0.8 * 255)
                .toString(16)
                .padStart(2, '0')
            ),
            colorWithAlpha(
              colors.gray2,
              Math.round(maxDarkOpacity * 255)
                .toString(16)
                .padStart(2, '0')
            ),
          ]}
          locations={[0, 0.35, 0.65, 0.85, 1]}
          start={start}
          end={end}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    overflow: 'hidden',
    zIndex: 10,
  },
});
