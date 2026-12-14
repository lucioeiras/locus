import { useAppTheme } from '@/lib/theme';
import { Check } from '@keyline-icons/react-native/icons/check';
import { ChevronDown } from '@keyline-icons/react-native/icons/chevron-down';
import { ChevronUp } from '@keyline-icons/react-native/icons/chevron-up';
import { useState } from 'react';
import { Pressable, ScrollView, View, Text } from 'react-native';
import { translate, useLocalization } from '@/lib/i18n';

type Props = {
  align?: 'left' | 'right';
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onSelect: (value: string) => void;
};
export function ProfileSelect({ label, value, options, onSelect, align = 'left' }: Props) {
  const { colors: themeColors } = useAppTheme();
  useLocalization();
  const [open, setOpen] = useState(false);
  const Caret = open ? ChevronUp : ChevronDown;
  return (
    <View className="relative shrink-0" style={{ zIndex: open ? 20 : 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={translate('%{label}: %{value}', {
          label: translate(label),
          value: translate(options.find((o) => o.value === value)?.label ?? value),
        })}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        onAccessibilityEscape={() => setOpen(false)}
        hitSlop={{ top: 5, bottom: 5 }}
        className="h-[42px] flex-row items-center gap-2 rounded-full border border-gray4 px-4"
      >
        <Text className="font-sans-medium text-sm text-gray10">
          {translate(options.find((o) => o.value === value)?.label ?? value)}
        </Text>
        <Caret size={16} color={themeColors.gray9} />
      </Pressable>
      {open && (
        <View
          testID={`${label.toLowerCase()}-dropdown`}
          accessibilityRole="menu"
          onAccessibilityEscape={() => setOpen(false)}
          className="absolute overflow-hidden rounded-xl border border-gray5 bg-gray3"
          style={{
            top: '100%',
            ...(align === 'right' ? { right: 0 } : { left: 0 }),
            marginTop: 8,
            width: 144,
            zIndex: 20,
            elevation: 8,
            shadowColor: '#000000',
            shadowOpacity: 0.3,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 4 },
          }}
        >
          <ScrollView
            style={{ maxHeight: 240 }}
            nestedScrollEnabled
            keyboardShouldPersistTaps="always"
          >
            {options.map((option) => (
              <Pressable
                key={option.value}
                accessibilityRole="menuitem"
                accessibilityLabel={translate(option.label)}
                accessibilityState={{ selected: option.value === value }}
                className={`min-h-12 flex-row items-center justify-between gap-3 px-4 py-3 ${option.value === value ? 'bg-gray4' : ''}`}
                onPress={() => {
                  onSelect(option.value);
                  setOpen(false);
                }}
              >
                <Text className="font-sans-medium text-sm text-gray11">
                  {translate(option.label)}
                </Text>
                {option.value === value && <Check size={16} color={themeColors.gray13} />}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
