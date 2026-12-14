import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check } from '@keyline-icons/react-native/icons/check';
import { ChevronDown } from '@keyline-icons/react-native/icons/chevron-down';
import { Cpu } from '@keyline-icons/react-native/icons/cpu';
import { useAppTheme } from '@/lib/theme';
import { useLocalization } from '@/lib/i18n';
import { getAIModelOptions } from '@/lib/ai/modelOptions';
import type { AIProvider } from '@/lib/ai/tagSettings';

export function AIModelSelect({
  provider,
  value,
  disabled,
  onChange,
}: {
  provider: AIProvider;
  value: string;
  disabled: boolean;
  onChange: (model: string) => void;
}) {
  const { t } = useLocalization();
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const options = getAIModelOptions(provider, value);
  const selected = options.find((option) => option.id === value);
  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Select AI model')}
        accessibilityState={{ expanded, disabled }}
        accessibilityValue={{ text: selected?.name ?? t('Select a model') }}
        disabled={disabled}
        onPress={() => setExpanded((previous) => !previous)}
        className={`rounded-full border bg-gray3 px-4 pt-3 ${expanded ? 'border-blue-400' : 'border-gray6'}`}
      >
        <View className="flex-row items-center gap-2">
          <Cpu size={14} color={colors.gray9} />
          <Text className="font-sans-medium text-xs text-gray9">{t('Model')}</Text>
        </View>
        <View className="min-h-12 flex-row items-center gap-3 py-2">
          <Text
            className={`min-w-0 flex-1 font-sans text-base ${selected ? 'text-gray13' : 'text-gray7'}`}
          >
            {selected?.name ?? t('Select a model')}
          </Text>
          <ChevronDown
            size={18}
            color={colors.gray9}
            style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
          />
        </View>
      </Pressable>
      {expanded && (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('Available AI models')}
          className="overflow-hidden rounded-full border border-gray6 bg-gray3"
        >
          {options.map((option) => (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityLabel={option.name}
              accessibilityState={{ checked: option.id === value, disabled }}
              disabled={disabled}
              onPress={() => {
                setExpanded(false);
                onChange(option.id);
              }}
              className={`min-h-14 flex-row items-center gap-3 px-4 py-3 active:opacity-70 ${option.id === value ? 'bg-gray4' : ''}`}
            >
              <View className="min-w-0 flex-1 gap-1">
                <Text className="font-sans text-base text-gray13">{option.name}</Text>
                {option.saved && (
                  <Text className="font-sans text-xs text-gray7">
                    {t('Previously saved model')}
                  </Text>
                )}
              </View>
              {option.id === value && <Check size={18} color={colors.blue2} />}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
