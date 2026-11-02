import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_TAG_AI_SETTINGS,
  loadTagAISettings,
  readTagAIKey,
  removeTagAIKey,
  saveTagAISettings,
  type TagAISettings,
} from './tagSettings';

export function useTagAISettingsForm(onModeChange?: (mode: TagAISettings['mode']) => void) {
  const [settings, setSettings] = useState<TagAISettings>(DEFAULT_TAG_AI_SETTINGS);
  const [key, setKey] = useState('');
  const [storedProvider, setStoredProvider] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const mounted = useRef(false);
  const version = useRef(0);
  const persisted = useRef<TagAISettings | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const savedSecret = useRef<string | null>(null);
  const pendingSave = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const enqueue = useCallback((operation: () => Promise<void>) => {
    queue.current = queue.current.catch(() => {}).then(operation);
  }, []);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const pending = pendingSave.current;
    pendingSave.current = null;
    pending?.();
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      flush();
    };
  }, [flush]);
  useEffect(() => {
    let active = true;
    void loadTagAISettings()
      .then(async (saved) => {
        const hasKey = Boolean(await readTagAIKey(saved).catch(() => null));
        if (!active) return;
        persisted.current = saved;
        setSettings(saved);
        setStoredProvider(hasKey ? saved.provider : null);
        onModeChange?.(saved.mode);
      })
      .catch(() => {
        if (active) setMessage('Could not load AI settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onModeChange]);

  useEffect(() => {
    pendingSave.current = null;
    if (
      loading ||
      settings.mode !== 'external' ||
      !settings.model.trim() ||
      (!key.trim() && storedProvider !== settings.provider)
    )
      return;
    const previous = persisted.current;
    if (
      (!key.trim() || key.trim() === savedSecret.current) &&
      previous?.mode === 'external' &&
      previous.provider === settings.provider &&
      previous.model === settings.model.trim()
    )
      return;
    const edit = version.current;
    const snapshot = { ...settings, model: settings.model.trim() };
    const secret = key.trim();
    pendingSave.current = () =>
      enqueue(async () => {
        if (edit !== version.current) return;
        if (mounted.current) {
          setSaving(true);
          setMessage('');
        }
        try {
          const unchangedSecret =
            persisted.current?.provider === snapshot.provider && savedSecret.current === secret;
          await saveTagAISettings(snapshot, unchangedSecret ? '' : secret);
          savedSecret.current = secret;
          const saved = await loadTagAISettings();
          persisted.current = saved;
          if (!mounted.current) return;
          setStoredProvider(saved.credentialId ? saved.provider : null);
          onModeChange?.(saved.mode);
          if (edit === version.current) {
            setSettings(saved);
            setMessage('');
          }
        } catch {
          if (mounted.current && edit === version.current)
            setMessage('Could not save AI settings. Check the model and API key.');
        } finally {
          if (mounted.current) setSaving(false);
        }
      });
    timer.current = setTimeout(flush, 700);
    return () => {
      clearTimeout(timer.current);
    };
  }, [settings, key, storedProvider, loading, enqueue, flush, onModeChange]);

  const change = (next: Partial<TagAISettings>) => {
    if (
      Object.entries(next).every(
        ([field, value]) => settings[field as keyof TagAISettings] === value
      )
    )
      return;
    version.current += 1;
    pendingSave.current = null;
    clearTimeout(timer.current);
    setSettings((previous) => ({ ...previous, ...next }));
    setMessage('');
  };
  const changeKey = (value: string) => {
    if (value === key) return;
    version.current += 1;
    pendingSave.current = null;
    clearTimeout(timer.current);
    setKey(value);
    if (!value) savedSecret.current = null;
    setMessage('');
  };
  const chooseMode = (mode: TagAISettings['mode']) => {
    if (mode === settings.mode) return;
    change({ mode });
    if (mode === 'external') return;
    setKey('');
    savedSecret.current = null;
    const edit = version.current;
    enqueue(async () => {
      if (edit !== version.current) return;
      if (mounted.current) setSaving(true);
      try {
        const saved = await loadTagAISettings();
        await saveTagAISettings({ ...saved, mode }, '');
        const next = { ...saved, mode };
        persisted.current = next;
        if (!mounted.current) return;
        onModeChange?.(mode);
        if (edit === version.current) {
          setSettings(next);
          setMessage('');
        }
      } catch {
        if (mounted.current && edit === version.current) {
          if (persisted.current) setSettings(persisted.current);
          setMessage('Could not save AI settings.');
        }
      } finally {
        if (mounted.current) setSaving(false);
      }
    });
  };
  const remove = () => {
    version.current += 1;
    pendingSave.current = null;
    clearTimeout(timer.current);
    const edit = version.current;
    enqueue(async () => {
      if (mounted.current) setSaving(true);
      try {
        await removeTagAIKey();
        const saved = await loadTagAISettings();
        persisted.current = saved;
        if (!mounted.current) return;
        setStoredProvider(null);
        onModeChange?.(saved.mode);
        if (edit === version.current) {
          setSettings(saved);
          setKey('');
          savedSecret.current = null;
          setMessage('API key removed. Local AI is active.');
        }
      } catch {
        if (mounted.current && edit === version.current)
          setMessage('Could not remove the API key. Check AI settings.');
      } finally {
        if (mounted.current) setSaving(false);
      }
    });
  };
  return {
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
  };
}
