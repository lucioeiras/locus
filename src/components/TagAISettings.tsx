import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Eye } from '@keyline-icons/react-native/icons/eye';
import { EyeOff } from '@keyline-icons/react-native/icons/eye-off';
import { KeyRound } from '@keyline-icons/react-native/icons/key-round';
import { Sparkles } from '@keyline-icons/react-native/icons/sparkles';
import { X } from '@keyline-icons/react-native/icons/x';
import { useLocalization } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';
import { AI_PROVIDERS, type TagAISettings as Settings } from '@/lib/ai/tagSettings';
import { AIModelSelect } from '@/components/AIModelSelect';
import { AIProviderLogo } from '@/components/AIProviderLogo';
import { AI_PROVIDER_HELP } from '@/lib/ai/providerHelp';
import { openExternalLink } from '@/lib/linkOpening';
import { useTagAISettingsForm } from '@/lib/ai/useTagAISettingsForm';

const providerNames = { openai: 'OpenAI', claude: 'Claude', gemini: 'Gemini' };
function SettingsRadio({
  label,
  selected,
  disabled,
  testID,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  testID: string;
  onPress: () => void;
  icon?: ReactNode;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityLabel={label}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-12 min-w-0 flex-1 flex-row items-center py-2 active:opacity-70 ${icon ? 'gap-1' : 'gap-2'}`}
    >
      <View
        className={`h-5 w-5 items-center justify-center rounded-full border ${selected ? 'border-blue-400' : 'border-gray6'}`}
      >
        {selected && <View className="h-2.5 w-2.5 rounded-full bg-blue-400" />}
      </View>
      {icon && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className="shrink-0"
        >
          {icon}
        </View>
      )}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        className="min-w-0 flex-shrink font-sans text-sm text-gray13"
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function TagAISettings({
  localModelControls,
  onModeChange,
}: {
  localModelControls?: ReactNode;
  onModeChange?: (mode: Settings['mode']) => void;
}) {
  const { t } = useLocalization();
  const { colors } = useAppTheme();
  const {
    settings,
    key,
    storedProvider,
    loading,
    saving,
    message,
    change,
    changeKey,
    chooseMode,
    remove,
    flush,
  } = useTagAISettingsForm(onModeChange);
  const [focused, setFocused] = useState<'key' | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [linkError, setLinkError] = useState('');
  const help = AI_PROVIDER_HELP[settings.provider];
  const providerName = providerNames[settings.provider];
  const openHelp = async (url: string) => {
    setLinkError('');
    try {
      await openExternalLink(url);
    } catch {
      setLinkError('Could not open this link.');
    }
  };
  const heading = (
    <View className="flex-row items-center gap-2">
      <Sparkles size={16} color={colors.gray11} />
      <Text className="font-sans-semibold text-sm uppercase tracking-wider text-gray11">
        {t('Artificial intelligence')}
      </Text>
    </View>
  );
  if (Platform.OS === 'web')
    return (
      <View className="gap-4 px-8 py-6">
        {heading}
        {localModelControls}
      </View>
    );
  return (
    <View className="gap-4 px-8 py-6">
      {heading}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('AI mode')}
        className="flex-row gap-2"
      >
        {(['off', 'local', 'external'] as const).map((mode) => (
          <SettingsRadio
            key={mode}
            testID={`tag-ai-mode-${mode}`}
            label={t(mode === 'off' ? 'AI off' : mode === 'local' ? 'Local AI' : 'External AI')}
            selected={settings.mode === mode}
            disabled={loading}
            onPress={() => chooseMode(mode)}
          />
        ))}
      </View>
      {settings.mode === 'off' && (
        <Text className="font-sans text-base text-gray9">
          {t(
            'AI is off. Only rule-based tag suggestions remain. Downloaded models and your saved API key are kept.'
          )}
        </Text>
      )}
      {settings.mode === 'local' && localModelControls}
      {settings.mode === 'external' && (
        <>
          <Text className="font-sans text-base leading-relaxed text-gray9">
            {t(
              'External AI automatically sends card text, selected images and reference tags to your provider, including article content for automatic summaries, and may consume API credits. Settings are saved automatically when the model and API key are filled in.'
            )}
          </Text>
          <Text className="font-sans text-sm leading-relaxed text-gray9">
            {t('For %{provider}: ', { provider: providerName })}
            <Text
              accessibilityRole="link"
              accessibilityLabel={t('View %{provider} model identifiers', {
                provider: providerName,
              })}
              onPress={() => void openHelp(help.models)}
              className="text-blue2 underline"
            >
              {t('Model identifiers')}
            </Text>
            {' · '}
            <Text
              accessibilityRole="link"
              accessibilityLabel={t('Get a %{provider} API key', { provider: providerName })}
              onPress={() => void openHelp(help.keys)}
              className="text-blue2 underline"
            >
              {t('API key')}
            </Text>
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('AI provider')}
            className="flex-row gap-2"
          >
            {AI_PROVIDERS.map((provider) => (
              <SettingsRadio
                key={provider}
                testID={`tag-ai-provider-${provider}`}
                label={providerNames[provider]}
                icon={<AIProviderLogo provider={provider} />}
                selected={settings.provider === provider}
                disabled={loading}
                onPress={() => {
                  if (provider === settings.provider) return;
                  change({ provider, model: '' });
                  changeKey('');
                  setShowKey(false);
                  setLinkError('');
                }}
              />
            ))}
          </View>
          <View className="gap-6">
            <View className="gap-2">
              <AIModelSelect
                key={settings.provider}
                provider={settings.provider}
                value={settings.model}
                disabled={loading}
                onChange={(model) => change({ model })}
              />
              <Text className="px-1 font-sans text-xs text-gray7">
                {t(
                  'These models support text and image analysis. Availability depends on your provider account.'
                )}
              </Text>
            </View>
            <View className="gap-2">
              <View
                className={`rounded-full border bg-gray3 px-4 pt-3 ${focused === 'key' ? 'border-blue-400' : 'border-gray6'}`}
              >
                <View className="flex-row items-center gap-2">
                  <KeyRound size={14} color={colors.gray9} />
                  <Text className="font-sans-medium text-xs text-gray9">{t('API key')}</Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <TextInput
                    accessibilityLabel={t('API key')}
                    value={key}
                    editable={!loading}
                    onChangeText={changeKey}
                    secureTextEntry={!showKey}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="none"
                    autoComplete="off"
                    onFocus={() => setFocused('key')}
                    onBlur={() => {
                      setFocused(null);
                      flush();
                    }}
                    placeholder={
                      storedProvider === settings.provider
                        ? t('Key saved; leave blank to keep it')
                        : t('Enter API key')
                    }
                    placeholderTextColor={colors.gray7}
                    selectionColor={colors.blue2}
                    style={{ color: colors.gray13 }}
                    className="min-h-12 min-w-0 flex-1 py-2 font-sans text-base"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t(showKey ? 'Hide API key' : 'Show API key')}
                    accessibilityState={{ disabled: loading }}
                    disabled={loading}
                    onPress={() => setShowKey((value) => !value)}
                    className="min-h-12 min-w-11 items-center justify-center active:opacity-70"
                  >
                    {showKey ? (
                      <EyeOff size={18} color={colors.gray9} />
                    ) : (
                      <Eye size={18} color={colors.gray9} />
                    )}
                  </Pressable>
                  {(key.length > 0 || storedProvider === settings.provider) && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t(
                        storedProvider === settings.provider ? 'Remove API key' : 'Clear API key'
                      )}
                      accessibilityState={{ disabled: loading || saving }}
                      disabled={loading || saving}
                      onPress={() => {
                        setShowKey(false);
                        if (storedProvider === settings.provider) remove();
                        else changeKey('');
                      }}
                      className="min-h-12 min-w-11 items-center justify-center active:opacity-70"
                    >
                      <X size={18} color={colors.gray9} />
                    </Pressable>
                  )}
                </View>
              </View>
              <Text className="px-1 font-sans text-xs leading-relaxed text-gray7">
                {t(
                  'The key is protected on this device and is not included in your library files. A new key replaces the previous one.'
                )}
              </Text>
            </View>
          </View>
        </>
      )}
      {(loading || saving) && (
        <ActivityIndicator
          accessibilityLabel={t(loading ? 'Loading AI settings' : 'Saving AI settings')}
          color={colors.gray7}
        />
      )}
      {!!(linkError || message) && (
        <Text accessibilityLiveRegion="polite" className="font-sans text-sm text-gray9">
          {t(linkError || message)}
        </Text>
      )}
    </View>
  );
}
