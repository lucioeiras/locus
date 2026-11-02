import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, ChevronDown, Cpu } from 'lucide-react-native';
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
        className={`rounded-2xl border bg-theme-surface px-4 pt-3 ${expanded ? 'border-blue-400' : 'border-theme-strongBorder'}`}
      >
        <View className="flex-row items-center gap-2">
          <Cpu size={14} color={colors.secondary} />
          <Text className="font-sans-medium text-xs text-theme-secondary">{t('Model')}</Text>
        </View>
        <View className="min-h-12 flex-row items-center gap-3 py-2">
          <Text
            className={`min-w-0 flex-1 font-sans text-base ${selected ? 'text-theme-foreground' : 'text-theme-muted'}`}
          >
            {selected?.name ?? t('Select a model')}
          </Text>
          <ChevronDown
            size={18}
            color={colors.secondary}
            style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
          />
        </View>
      </Pressable>
      {expanded && (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('Available AI models')}
          className="overflow-hidden rounded-2xl border border-theme-strongBorder bg-theme-surface"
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
              className={`min-h-14 flex-row items-center gap-3 px-4 py-3 active:opacity-70 ${option.id === value ? 'bg-theme-raised' : ''}`}
            >
              <View className="min-w-0 flex-1 gap-1">
                <Text className="font-sans text-base text-theme-foreground">{option.name}</Text>
                {option.saved && (
                  <Text className="font-sans text-xs text-theme-muted">
                    {t('Previously saved model')}
                  </Text>
                )}
              </View>
              {option.id === value && <Check size={18} color={colors.blue} />}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
