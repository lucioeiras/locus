import { useLocalization } from '@/lib/i18n';
import { useAppTheme, type ThemePreference } from '@/lib/theme';
import { Sun } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

const options: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function AppearanceSettings() {
  const { preference, setPreference, colors } = useAppTheme();
  const { t } = useLocalization();
  return (
    <View className="gap-4 border-b border-gray4 px-8 py-6">
      <View className="flex-row items-center gap-2">
        <Sun size={16} color={colors.gray11} />
        <Text className="font-sans-semibold text-sm uppercase tracking-wider text-gray11">
          {t('Appearance')}
        </Text>
      </View>
      <Text className="font-sans text-base leading-relaxed text-gray9">
        {t('Choose the appearance used by Locus.')}
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('Select app appearance')}
        className="gap-1"
      >
        {options.map(({ value, label }) => (
          <Pressable
            key={value}
            onPress={() => void setPreference(value)}
            accessibilityRole="radio"
            accessibilityLabel={t(label)}
            accessibilityState={{ checked: preference === value }}
            testID={`appearance-${value}`}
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
