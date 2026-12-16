import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
import { CircleX as CircleXFill } from '@keyline-icons/react-native/fill/icons/circle-x';
import { Calendar } from '@keyline-icons/react-native/icons/calendar';
import { Folder } from '@keyline-icons/react-native/icons/folder';
import { Hash } from '@keyline-icons/react-native/icons/hash';
import { Search } from '@keyline-icons/react-native/icons/search';
import { X } from '@keyline-icons/react-native/icons/x';
import { type ReactNode, type RefObject, useRef } from 'react';
import {
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { GlassSurface, supportsLiquidGlass } from '@/components/effects/GlassSurface';
import { translate, useLocalization } from '@/lib/i18n';

export const SEARCH_BAR_VERTICAL_MARGIN = 12;
/** Height of the search pill; the board's add button matches it. */
export const SEARCH_BAR_HEIGHT = 48;
/** On iOS, matches the native tab bar's side inset (21pt) so both line up. */
export const SEARCH_BAR_HORIZONTAL_MARGIN = Platform.OS === 'ios' ? 21 : 14;

type SearchFilter = {
  kind: 'tag' | 'folder' | 'date';
  label: string;
  onRemove: () => void;
};

type SearchBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  visible?: boolean;
  filters?: SearchFilter[];
  blurTarget?: RefObject<View | null>;
  trailingAction?: ReactNode;
  bottomOffset?: number;
  onRowLayout?: (event: LayoutChangeEvent) => void;
};

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search cards, tags, notes...',
  visible = true,
  filters = [],
  blurTarget,
  trailingAction,
  bottomOffset = 0,
  onRowLayout,
}: SearchBarProps) {
  const { colors: themeColors } = useAppTheme();
  useLocalization();
  const inputRef = useRef<TextInput>(null);

  if (!visible) return null;

  const handleClear = () => {
    onChangeText('');
    inputRef.current?.focus();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="w-full bg-transparent"
      style={{
        position: 'absolute',
        right: 0,
        bottom: bottomOffset,
        left: 0,
        zIndex: 1000,
        elevation: 1000,
      }}
    >
      <View
        className="w-auto flex-row items-center gap-3"
        style={{
          marginVertical: SEARCH_BAR_VERTICAL_MARGIN,
          marginHorizontal: SEARCH_BAR_HORIZONTAL_MARGIN,
        }}
        onLayout={onRowLayout}
      >
        <View
          className="flex-1 rounded-full"
          style={
            supportsLiquidGlass()
              ? undefined
              : {
                  shadowColor: '#A1A1AA',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.1,
                  shadowRadius: 10,
                  elevation: 8,
                }
          }
        >
          <GlassSurface testID="search-bar-surface" blurTarget={blurTarget} style={styles.surface}>
            <Search size={18} color={themeColors.gray10} strokeWidth={2} />

            <View className="flex-1 flex-row flex-nowrap items-center gap-2">
              {filters.map((filter) => {
                const isTag = filter.kind === 'tag';
                const Icon = isTag ? Hash : filter.kind === 'date' ? Calendar : Folder;
                const isDate = filter.kind === 'date';
                const iconColor = isTag
                  ? themeColors.blue2
                  : isDate
                    ? themeColors.amber3
                    : themeColors.purple1;
                return (
                  <Pressable
                    key={`${filter.kind}:${filter.label}`}
                    onPress={filter.onRemove}
                    accessibilityRole="button"
                    accessibilityLabel={translate('Remove %{kind} filter %{label}', {
                      kind: translate(filter.kind),
                      label: filter.label,
                    })}
                    className="max-w-full flex-row items-center gap-1.5 rounded-full border px-3 py-1.5 active:opacity-70"
                    style={{
                      backgroundColor: colorWithAlpha(iconColor, '1F'),
                      borderColor: colorWithAlpha(iconColor, '66'),
                    }}
                  >
                    <Icon size={16} color={iconColor} strokeWidth={2} />
                    <Text
                      numberOfLines={1}
                      className={`max-w-[180px] font-sans-medium text-base ${isTag ? 'text-blue2' : isDate ? 'text-amber3' : 'text-purple1'}`}
                    >
                      {filter.label}
                    </Text>
                    <X size={14} color={iconColor} strokeWidth={2} />
                  </Pressable>
                );
              })}
              <TextInput
                ref={inputRef}
                value={value}
                onChangeText={onChangeText}
                placeholder={translate(filters.length > 0 ? 'Search within...' : placeholder)}
                accessibilityLabel={translate(placeholder)}
                placeholderTextColor={themeColors.gray7}
                className="min-w-0 flex-1 font-sans text-xl text-gray13 leading-tight"
                returnKeyType="search"
                multiline={false}
                scrollEnabled
                autoCorrect={false}
                autoCapitalize="none"
                clearButtonMode="never"
              />
            </View>
            {value.length > 0 && (
              <Pressable
                onPress={handleClear}
                hitSlop={10}
                className="items-center justify-center active:opacity-70"
                accessibilityLabel={translate('Clear search')}
                accessibilityRole="button"
              >
                <CircleXFill size={20} color={themeColors.gray7} />
              </Pressable>
            )}
          </GlassSurface>
        </View>
        {trailingAction}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  surface: {
    minHeight: SEARCH_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
});
