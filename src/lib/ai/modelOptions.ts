import type { AIProvider } from './tagSettings';

export type AIModelOption = { id: string; name: string; saved?: boolean };

// Text + image input, text output. Curated from the official catalogs on 2026-11-02.
// Sources are linked in providerHelp.ts. Keep IDs here, never in user-entered text.
export const AI_MODEL_OPTIONS: Record<AIProvider, readonly AIModelOption[]> = {
  openai: [
    { id: 'gpt-6-luna', name: 'GPT-6 Luna' },
    { id: 'gpt-6.1-sol', name: 'GPT-6.1 Sol' },
    { id: 'gpt-6-astra', name: 'GPT-6 Astra' },
  ],
  claude: [
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
  ],
  gemini: [
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite' },
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' },
    { id: 'gemini-4-argon', name: 'Gemini 4 Argon' },
  ],
};

export function getAIModelOptions(
  provider: AIProvider,
  currentModel: string
): readonly AIModelOption[] {
  const options = AI_MODEL_OPTIONS[provider];
  if (!currentModel || options.some((option) => option.id === currentModel)) return options;
  // Opening Settings never migrates or silently replaces an existing model.
  return [{ id: currentModel, name: currentModel, saved: true }, ...options];
}
