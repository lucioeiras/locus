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
      className="flex-row items-center gap-1.5 rounded-2xl border border-theme-border px-4 py-2"
      style={
        selected
          ? {
              backgroundColor: colorWithAlpha(themeColors.foreground, '1F'),
              borderColor: colorWithAlpha(themeColors.foreground, '66'),
            }
          : undefined
      }
    >
      <Icon
        size={16}
        color={selected ? themeColors.foreground : themeColors.secondary}
        {...(Icon === YoutubeLogoIcon ? { weight: 'regular' as const } : { strokeWidth: 2 })}
      />
      <Text
        className={`font-sans-medium text-sm ${selected ? 'text-theme-foreground' : 'text-theme-body'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
