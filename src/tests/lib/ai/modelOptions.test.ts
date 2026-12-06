import { AI_MODEL_OPTIONS, getAIModelOptions } from '@/lib/ai/modelOptions';

it('keeps catalogs separate by provider with unique API identifiers', () => {
  for (const [provider, options] of Object.entries(AI_MODEL_OPTIONS)) {
    expect(options.length).toBeGreaterThan(0);
    expect(new Set(options.map((option) => option.id)).size).toBe(options.length);
    expect(
      options.every((option) =>
        option.id.startsWith(provider === 'openai' ? 'gpt-' : `${provider}-`)
      )
    ).toBe(true);
  }
});
it('preserves an existing model without adding an arbitrary editable entry', () => {
  expect(getAIModelOptions('claude', 'saved-model')[0]).toEqual({
    id: 'saved-model',
    name: 'saved-model',
    saved: true,
  });
  expect(getAIModelOptions('claude', '')).toEqual(AI_MODEL_OPTIONS.claude);
  expect(getAIModelOptions('claude', 'claude-haiku-5-5')).toEqual(AI_MODEL_OPTIONS.claude);
});
