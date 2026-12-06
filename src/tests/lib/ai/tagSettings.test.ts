import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  loadTagAISettings,
  readTagAIKey,
  removeTagAIKey,
  saveTagAISettings,
} from '@/lib/ai/tagSettings';

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(() => Promise.resolve()),
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 7,
}));
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
});
const settings = { mode: 'external' as const, provider: 'claude' as const, model: 'test-model' };
it('defaults to local and keeps credentials out of ordinary storage', async () => {
  expect((await loadTagAISettings()).mode).toBe('local');
  await saveTagAISettings(settings, 'test-only-credential');
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
    expect.any(String),
    'test-only-credential',
    { keychainAccessible: 7 }
  );
  const saved = await loadTagAISettings();
  expect(saved).toMatchObject(settings);
  expect(
    JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()))
  ).not.toContain('test-only-credential');
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue('test-only-credential');
  expect(await readTagAIKey(saved)).toBe('test-only-credential');
});
it('keeps the existing key when the masked field is left empty, then replaces and removes it', async () => {
  await saveTagAISettings(settings, 'test-old-credential');
  const old = await loadTagAISettings();
  await saveTagAISettings(settings, '');
  expect((await loadTagAISettings()).credentialId).toBe(old.credentialId);
  await saveTagAISettings(settings, 'test-new-credential');
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(old.credentialId);
  await removeTagAIKey();
  expect(await loadTagAISettings()).toMatchObject({ mode: 'local', credentialId: undefined });
});
it('does not enable external mode if secure storage fails', async () => {
  jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error('Unavailable'));
  await expect(saveTagAISettings(settings, 'test-only-credential')).rejects.toThrow();
  expect((await loadTagAISettings()).mode).toBe('local');
});
it('requires a model and credential and refuses external mode on web', async () => {
  await expect(saveTagAISettings(settings, '')).rejects.toThrow();
  await expect(
    saveTagAISettings({ ...settings, model: ' ' }, 'test-only-credential')
  ).rejects.toThrow();
  Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
  await expect(saveTagAISettings(settings, 'test-only-credential')).rejects.toThrow();
  expect((await loadTagAISettings()).mode).toBe('local');
});
it('rolls back an uncommitted secret if saving preferences fails', async () => {
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('Full'));
  await expect(saveTagAISettings(settings, 'test-only-credential')).rejects.toThrow();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(
    expect.stringMatching(/^locus\.tag-ai\.key\./)
  );
  expect((await loadTagAISettings()).mode).toBe('local');
});

it('persists off mode without removing the saved credential', async () => {
  await saveTagAISettings(settings, 'test-only-credential');
  const saved = await loadTagAISettings();
  await saveTagAISettings({ ...saved, mode: 'off' }, '');
  expect(await loadTagAISettings()).toMatchObject({ ...saved, mode: 'off' });
  expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
});
