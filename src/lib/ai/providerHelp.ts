import type { AIProvider } from './tagSettings';

export const AI_PROVIDER_HELP: Record<AIProvider, { models: string; keys: string }> = {
  openai: {
    models: 'https://developers.openai.com/api/docs/models',
    keys: 'https://platform.openai.com/api-keys',
  },
  claude: {
    models: 'https://platform.claude.com/docs/en/models/overview',
    keys: 'https://platform.claude.com/settings/keys',
  },
  gemini: {
    models: 'https://ai.google.dev/gemini-api/docs/models',
    keys: 'https://aistudio.google.com/api-keys',
  },
};
