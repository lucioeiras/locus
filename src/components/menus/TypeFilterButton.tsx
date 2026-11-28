import { YoutubeLogoIcon } from 'phosphor-react-native';
import type { ComponentType } from 'react';
import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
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
      className="flex-row items-center gap-1.5 rounded-2xl border border-gray5 px-4 py-2"
      style={
        selected
          ? {
              backgroundColor: colorWithAlpha(themeColors.gray13, '1F'),
              borderColor: colorWithAlpha(themeColors.gray13, '66'),
            }
          : undefined
      }
    >
      <Icon
        size={16}
        color={selected ? themeColors.gray13 : themeColors.gray9}
        {...(Icon === YoutubeLogoIcon ? { weight: 'regular' as const } : { strokeWidth: 2 })}
      />
      <Text className={`font-sans-medium text-sm ${selected ? 'text-gray13' : 'text-gray10'}`}>
        {label}
      </Text>
    </Pressable>
  );
}
