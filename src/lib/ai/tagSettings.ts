import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const AI_PROVIDERS = ['openai', 'claude', 'gemini'] as const;
export type AIProvider = (typeof AI_PROVIDERS)[number];
export type TagAISettings = {
  mode: 'off' | 'local' | 'external';
  provider: AIProvider;
  model: string;
  credentialId?: string;
};
export const DEFAULT_TAG_AI_SETTINGS: TagAISettings = {
  mode: 'local',
  provider: 'openai',
  model: '',
};
const SETTINGS_KEY = 'locus.tag-ai.settings.v1';
const SECRET_PREFIX = 'locus.tag-ai.key.';
const listeners = new Set<() => void>();
let revision = 0;
export const getTagAIRevision = () => revision;
export function subscribeTagAISettings(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function changed() {
  revision += 1;
  listeners.forEach((listener) => listener());
}

export async function loadTagAISettings(): Promise<TagAISettings> {
  if (Platform.OS === 'web') return { ...DEFAULT_TAG_AI_SETTINGS };
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  try {
    const value = JSON.parse(raw ?? 'null');
    if (
      !value ||
      !AI_PROVIDERS.includes(value.provider) ||
      !['off', 'local', 'external'].includes(value.mode) ||
      typeof value.model !== 'string' ||
      value.model.length > 200
    )
      return { ...DEFAULT_TAG_AI_SETTINGS };
    return {
      mode: value.mode,
      provider: value.provider,
      model: value.model,
      credentialId:
        typeof value.credentialId === 'string' &&
        /^locus\.tag-ai\.key\.[a-z0-9-]+$/.test(value.credentialId)
          ? value.credentialId
          : undefined,
    };
  } catch {
    return { ...DEFAULT_TAG_AI_SETTINGS };
  }
}

export async function readTagAIKey(settings: TagAISettings): Promise<string | null> {
  if (Platform.OS === 'web' || !settings.credentialId) return null;
  return SecureStore.getItemAsync(settings.credentialId);
}

/** Commit the secret first; never enable external sending if key storage fails. */
export async function saveTagAISettings(
  settings: Pick<TagAISettings, 'mode' | 'provider' | 'model'>,
  apiKey: string
): Promise<void> {
  if (Platform.OS === 'web') throw new Error('External AI is available on iOS and Android.');
  const previous = await loadTagAISettings();
  const model = settings.model.trim();
  if (
    !AI_PROVIDERS.includes(settings.provider) ||
    !['off', 'local', 'external'].includes(settings.mode)
  )
    throw new Error('Invalid AI settings.');
  const key = apiKey.trim();
  let credentialId = previous.provider === settings.provider ? previous.credentialId : undefined;
  if (settings.mode === 'external' && (!model || model.length > 200 || (!key && !credentialId))) {
    throw new Error('Enter a model and API key.');
  }
  let newCredential: string | undefined;
  if (key) {
    newCredential = `${SECRET_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    await SecureStore.setItemAsync(newCredential, key, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    credentialId = newCredential;
  }
  try {
    await AsyncStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ mode: settings.mode, provider: settings.provider, model, credentialId })
    );
  } catch {
    if (newCredential) await SecureStore.deleteItemAsync(newCredential).catch(() => {});
    throw new Error('Could not save AI settings.');
  }
  changed();
  if (previous.credentialId && previous.credentialId !== credentialId) {
    await SecureStore.deleteItemAsync(previous.credentialId).catch(() => {});
  }
}

export async function removeTagAIKey(): Promise<void> {
  const previous = await loadTagAISettings();
  // Disable sending before deletion, including when SecureStore is unavailable.
  await AsyncStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({ ...previous, mode: 'local', credentialId: undefined })
  );
  changed();
  if (previous.credentialId) await SecureStore.deleteItemAsync(previous.credentialId);
}
