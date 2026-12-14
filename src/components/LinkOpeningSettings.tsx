import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SquareArrowOutUpRight } from '@keyline-icons/react-native/icons/square-arrow-out-up-right';

import { useAppTheme } from '@/lib/theme';
import { useLocalization } from '@/lib/i18n';
import {
  readLinkOpeningPreference,
  writeLinkOpeningPreference,
  type LinkOpeningPreference,
} from '@/lib/linkOpening';

const options: { value: LinkOpeningPreference; label: string }[] = [
  { value: 'device', label: 'Default browser' },
  { value: 'embedded', label: 'In-app browser' },
];

export function LinkOpeningSettings() {
  const { colors } = useAppTheme();
  const { t } = useLocalization();
  const [preference, setPreference] = useState<LinkOpeningPreference>('device');

  useEffect(() => {
    let mounted = true;
    void readLinkOpeningPreference().then((value) => {
      if (mounted) setPreference(value);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const choose = (value: LinkOpeningPreference) => {
    setPreference(value);
    void writeLinkOpeningPreference(value);
  };

  return (
    <View className="gap-4 px-8 py-6">
      <View className="flex-row items-center gap-2">
        <SquareArrowOutUpRight size={16} color={colors.gray11} />
        <Text className="font-sans-semibold text-sm uppercase tracking-wider text-gray11">
          {t('Links')}
        </Text>
      </View>
      <Text className="font-sans text-base leading-relaxed text-gray9">
        {t('Choose where links open.')}
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('Select link browser')}
        className="gap-1"
      >
        {options.map(({ value, label }) => (
          <Pressable
            key={value}
            onPress={() => choose(value)}
            accessibilityRole="radio"
            accessibilityLabel={t(label)}
            accessibilityState={{ checked: preference === value }}
            testID={`link-opening-${value}`}
            className="min-h-12 flex-row items-center gap-3 py-2 active:opacity-70"
          >
            <View
              className={`h-5 w-5 items-center justify-center rounded-full border ${preference === value ? 'border-blue2' : 'border-gray6'}`}
            >
              {preference === value && <View className="h-2.5 w-2.5 rounded-full bg-blue2" />}
            </View>
            <Text className="font-sans text-base text-gray13">{t(label)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
