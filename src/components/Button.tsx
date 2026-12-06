import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
import { BlurView } from 'expo-blur';
import {
  ReactElement,
  ReactNode,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
} from 'react';
import { Pressable, Text, View } from 'react-native';

export const ButtonSizeContext = createContext<'default' | 'small' | 'medium'>('default');

type ButtonProps = {
  accessibilityLabel: string;
  testID?: string;
  icon?: ReactNode;
  text?: string;
  onPress: () => void;
  disabled?: boolean;
  /** `medium` sits between `small` and `default`: larger than small, narrow enough for two side by side. */
  size?: 'default' | 'small' | 'medium';
  variant?: 'primary' | 'secondary';
  backgroundColor?: string;
  selectedColor?: string;
  contentColor?: string;
  shadowColor?: string;
  shadowOpacity?: number;
  accessibilityRole?: 'button' | 'tab';
  selected?: boolean;
  expanded?: boolean;
  iconSize?: number;
  textWeight?: 'medium' | 'semibold';
  compact?: boolean;
};

/** Rounded floating action with optional icon and text. */
export function Button({
  accessibilityLabel,
  testID,
  icon,
  text,
  onPress,
  disabled = false,
  size,
  variant = 'secondary',
  backgroundColor,
  selectedColor,
  contentColor,
  shadowColor,
  shadowOpacity = 0,
  accessibilityRole = 'button',
  selected,
  expanded,
  iconSize,
  textWeight = 'semibold',
  compact = false,
}: ButtonProps) {
  const { colors: themeColors, isDark } = useAppTheme();
  const inheritedSize = useContext(ButtonSizeContext);
  const foreground =
    selectedColor && selected
      ? themeColors.gray2
      : (contentColor ?? (variant === 'primary' ? themeColors.gray2 : themeColors.gray13));
  const resolvedSize = size ?? inheritedSize;
  const isSmall = resolvedSize === 'small';
  const isMedium = resolvedSize === 'medium';
  const iconElement = isValidElement<{ size?: number; color?: string }>(icon) ? icon : undefined;
  const normalizedIcon =
    iconElement && 'size' in iconElement.props
      ? cloneElement(iconElement as ReactElement<{ size?: number; color?: string }>, {
          size: iconSize ?? (isSmall ? 20 : isMedium ? 22 : 24),
          color: foreground,
        })
      : icon;

  return (
    <View
      className="rounded-full"
      style={{
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 'auto',
        shadowColor: shadowColor ?? themeColors.gray13,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity,
        shadowRadius: 8,
        elevation: 6,
      }}
    >
      <Pressable
        testID={testID}
        onPress={onPress}
        disabled={disabled}
        className={`flex-row items-center justify-center overflow-hidden rounded-full active:opacity-80 disabled:opacity-50 ${isSmall ? (compact ? 'gap-1.5' : 'gap-2') : isMedium ? 'gap-2' : 'gap-3'} ${text ? (isSmall ? (compact ? 'px-3 py-2' : 'px-4 py-3') : isMedium ? 'px-4 py-4' : 'px-6 py-4') : isSmall ? 'p-3' : isMedium ? 'p-3.5' : 'p-4'} ${variant === 'secondary' && !(selectedColor && selected) && 'border border-gray4'}`}
        style={
          selectedColor && selected
            ? {
                backgroundColor: selectedColor,
              }
            : variant === 'primary'
              ? { backgroundColor: backgroundColor ?? themeColors.gray13 }
              : undefined
        }
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{
          disabled,
          ...(selected === undefined ? {} : { selected }),
          ...(expanded === undefined ? {} : { expanded }),
        }}
      >
        {variant === 'secondary' && !(selectedColor && selected) && (
          <>
            <BlurView
              intensity={48}
              tint={isDark ? 'dark' : 'light'}
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
              }}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
                borderRadius: 999,
                backgroundColor: colorWithAlpha(themeColors.gray2, '33'),
              }}
            />
          </>
        )}
        {normalizedIcon}
        {text ? (
          <Text
            numberOfLines={1}
            style={{ color: foreground }}
            className={`font-sans-${textWeight} ${isSmall ? 'text-sm' : isMedium ? 'text-base' : 'text-lg'}`}
          >
            {text}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}
