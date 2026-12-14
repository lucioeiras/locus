import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
import { BlurView } from 'expo-blur';
import { Search } from '@keyline-icons/react-native/icons/search';
import { X } from '@keyline-icons/react-native/icons/x';
import { type RefObject, useRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { translate, useLocalization } from '@/lib/i18n';

export const COMPACT_SEARCH_BAR_HEIGHT = 48;

type CompactSearchBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  accessibilityLabel?: string;
  inputRef?: RefObject<TextInput | null>;
  blurTarget?: RefObject<View | null>;
};

/** Smaller version of the board's floating search bar, for pickers and sheets. */
export function CompactSearchBar({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  inputRef,
  blurTarget,
}: CompactSearchBarProps) {
  const { colors: themeColors, isDark } = useAppTheme();
  useLocalization();
  const ownRef = useRef<TextInput>(null);
  const ref = inputRef ?? ownRef;

  return (
    <View
      className="rounded-full"
      style={{
        height: COMPACT_SEARCH_BAR_HEIGHT,
        shadowColor: '#A1A1AA',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 8,
      }}
    >
      <View
        className="h-full flex-row items-center gap-3 overflow-hidden rounded-full border border-gray13/15 px-5"
        style={{ backgroundColor: colorWithAlpha(themeColors.gray2, '33') }}
      >
        <BlurView
          intensity={48}
          tint={isDark ? 'dark' : 'light'}
          blurTarget={blurTarget}
          blurMethod="dimezisBlurView"
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <Search size={16} color={themeColors.gray8} strokeWidth={2} />
        <TextInput
          ref={ref}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          accessibilityLabel={accessibilityLabel ?? placeholder}
          placeholderTextColor={isDark ? themeColors.gray9 : themeColors.gray11}
          className="min-w-0 flex-1 font-sans text-lg text-gray13 leading-tight"
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="never"
        />
        {value.length > 0 && (
          <Pressable
            onPress={() => {
              onChangeText('');
              ref.current?.focus();
            }}
            hitSlop={10}
            className="p-1.5 rounded-full bg-gray5 items-center justify-center active:opacity-70"
            accessibilityLabel={translate('Clear search')}
            accessibilityRole="button"
          >
            <X size={12} color={themeColors.gray11} strokeWidth={2} />
          </Pressable>
        )}
      </View>
    </View>
  );
}
