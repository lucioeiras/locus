import { YoutubeLogoIcon } from 'phosphor-react-native';
import type { ComponentType } from 'react';
import { useAppTheme } from '@/lib/theme';
import { Pressable, Text } from 'react-native';

export function TypeFilterButton({
  label,
  icon: Icon,
  selected,
  onPress,
}: {
  label: string;
  icon: ComponentType<{ size?: number; color?: string }>;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors: themeColors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      className={`flex-row items-center gap-1.5 rounded-full px-4 py-2 ${selected ? '' : 'border border-gray5'}`}
      style={
        selected
          ? {
              backgroundColor: themeColors.gray13,
            }
          : undefined
      }
    >
      <Icon
        size={16}
        color={selected ? themeColors.gray2 : themeColors.gray9}
        {...(Icon === YoutubeLogoIcon ? { weight: 'regular' as const } : { strokeWidth: 2 })}
      />
      <Text
        className={`font-sans-medium text-sm ${selected ? 'text-gray13' : 'text-gray10'}`}
        style={selected ? { color: themeColors.gray2 } : undefined}
      >
        {label}
      </Text>
    </Pressable>
  );
}
