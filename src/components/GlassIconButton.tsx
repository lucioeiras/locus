import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GlassSurface, supportsLiquidGlass } from '@/components/effects/GlassSurface';

type GlassIconButtonProps = {
  accessibilityLabel: string;
  icon: ReactNode;
  onPress: () => void;
  testID?: string;
  expanded?: boolean;
  selected?: boolean;
  disabled?: boolean;
  /** Tints the glass, e.g. the dark primary add button. */
  tintColor?: string;
  /** Diameter of the round button. */
  size?: number;
};

/** Round icon button on a Liquid Glass surface (blur fallback off iOS 26). */
export function GlassIconButton({
  accessibilityLabel,
  icon,
  onPress,
  testID,
  expanded,
  selected,
  disabled = false,
  tintColor,
  size = 48,
}: GlassIconButtonProps) {
  return (
    <View
      style={supportsLiquidGlass() ? undefined : tintColor ? styles.tintedShadow : styles.shadow}
    >
      <GlassSurface interactive tintColor={tintColor}>
        <Pressable
          testID={testID}
          onPress={onPress}
          disabled={disabled}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{
            disabled,
            ...(expanded === undefined ? {} : { expanded }),
            ...(selected === undefined ? {} : { selected }),
          }}
          className="items-center justify-center rounded-full active:opacity-70 disabled:opacity-50"
          style={{ width: size, height: size }}
        >
          {icon}
        </Pressable>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    borderRadius: 999,
    shadowColor: '#A1A1AA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
  },
  tintedShadow: {
    borderRadius: 999,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 6,
  },
});
