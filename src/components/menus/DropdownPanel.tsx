import type { RefObject } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { GlassSurface, supportsLiquidGlass } from '@/components/effects/GlassSurface';

export const DROPDOWN_ROW_CLASS =
  'min-h-12 flex-row items-center rounded-full px-4 py-3 active:bg-gray4';

export function DropdownPanel({
  children,
  className = '',
  style,
  blurTarget,
  ...props
}: ViewProps & { blurTarget?: RefObject<View | null> }) {
  // Positioning classes (e.g. `absolute right-4`) stay on a plain wrapper,
  // since NativeWind classes don't reach the native glass view.
  return (
    <View
      {...props}
      accessibilityRole="menu"
      className={className}
      style={[supportsLiquidGlass() ? undefined : styles.panel, style]}
    >
      <GlassSurface blurTarget={blurTarget} opaque style={styles.surface}>
        {children}
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    flexShrink: 1,
    borderRadius: 26,
    overflow: 'hidden',
  },
  panel: {
    borderRadius: 26,
    elevation: 10,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
});
