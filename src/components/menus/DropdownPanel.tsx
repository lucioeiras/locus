import { BlurView } from 'expo-blur';
import type { RefObject } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';

export const DROPDOWN_ROW_CLASS =
  'min-h-12 flex-row items-center rounded-2xl px-4 py-3 active:bg-theme-raised';

export function DropdownPanel({
  children,
  className = '',
  style,
  blurTarget,
  ...props
}: ViewProps & { blurTarget?: RefObject<View | null> }) {
  const { colors, isDark } = useAppTheme();

  return (
    <View
      {...props}
      accessibilityRole="menu"
      className={`overflow-hidden rounded-[26px] border border-theme-raised ${className}`}
      style={[
        styles.panel,
        { backgroundColor: colorWithAlpha(colors.surface, isDark ? 'B3' : 'A6') },
        style,
      ]}
    >
      <BlurView
        intensity={88}
        tint={isDark ? 'dark' : 'light'}
        blurTarget={blurTarget}
        blurMethod={blurTarget ? 'dimezisBlurView' : undefined}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    elevation: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
});
