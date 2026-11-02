import { openExternalLink } from '@/lib/linkOpening';
import { Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TagAISettings } from '@/components/TagAISettings';
import {
  loadTagAISettings,
  readTagAIKey,
  removeTagAIKey,
  saveTagAISettings,
  type TagAISettings as Settings,
} from '@/lib/ai/tagSettings';

jest.mock('@/lib/linkOpening', () => ({ openExternalLink: jest.fn() }));
jest.mock('@/lib/ai/tagSettings', () => ({
  AI_PROVIDERS: ['openai', 'claude', 'gemini'],
  DEFAULT_TAG_AI_SETTINGS: { mode: 'local', provider: 'openai', model: '' },
  loadTagAISettings: jest.fn(),
  readTagAIKey: jest.fn(),
  saveTagAISettings: jest.fn(),
  removeTagAIKey: jest.fn(),
}));
const mockLoadSettings = jest.mocked(loadTagAISettings);
let mockSaved: Settings;
async function selectModel(name: string) {
  await fireEvent.press(screen.getByRole('button', { name: 'Select AI model' }));
  await fireEvent.press(screen.getByRole('radio', { name }));
}
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(openExternalLink).mockResolvedValue(undefined);
  mockSaved = { mode: 'local', provider: 'openai', model: '' };
  mockLoadSettings.mockImplementation(async () => ({ ...mockSaved }));
  jest.mocked(saveTagAISettings).mockImplementation(async (settings, secret) => {
    mockSaved = {
      ...settings,
      credentialId: secret ? 'saved-test-credential' : mockSaved.credentialId,
    };
  });
  jest.mocked(readTagAIKey).mockResolvedValue(null);
  jest.mocked(removeTagAIKey).mockImplementation(async () => {
    mockSaved = { ...mockSaved, mode: 'local', credentialId: undefined };
  });
});
afterEach(() => jest.useRealTimers());
it('saves complete external settings automatically after a pause without a save button', async () => {
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await fireEvent.press(view.getByRole('radio', { name: 'External AI' }));
  expect(view.queryByLabelText('Save AI settings')).toBeNull();
  await selectModel('GPT-6 Luna');
  await act(() => jest.advanceTimersByTimeAsync(700));
  expect(saveTagAISettings).not.toHaveBeenCalled();
  await fireEvent.changeText(view.getByLabelText('API key'), 'test-only-credential');
  expect(view.getByLabelText('API key').props.secureTextEntry).toBe(true);
  await act(() => jest.advanceTimersByTimeAsync(699));
  expect(saveTagAISettings).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTimeAsync(1));
  expect(saveTagAISettings).toHaveBeenCalledTimes(1);
  expect(saveTagAISettings).toHaveBeenCalledWith(
    expect.objectContaining({ mode: 'external', provider: 'openai', model: 'gpt-6-luna' }),
    'test-only-credential'
  );
  expect(view.queryByText('Changes saved automatically.')).toBeNull();
  await act(() => jest.advanceTimersByTimeAsync(2000));
  expect(saveTagAISettings).toHaveBeenCalledTimes(1);
});

it('shows local model controls only in local mode and external fields only in external mode', async () => {
  const view = await render(
    <TagAISettings localModelControls={<Text>Local model controls</Text>} />
  );
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  expect(view.getByText('Local model controls')).toBeTruthy();
  expect(view.queryByLabelText('AI provider')).toBeNull();
  expect(view.queryByLabelText('API key')).toBeNull();
  expect(view.queryByLabelText('Select AI model')).toBeNull();
  await fireEvent.press(view.getByRole('radio', { name: 'External AI' }));
  expect(view.queryByText('Local model controls')).toBeNull();
  expect(view.getByLabelText('AI provider')).toBeTruthy();
  expect(view.getByLabelText('API key')).toBeTruthy();
  await fireEvent.press(view.getByRole('radio', { name: 'Local AI' }));
  await waitFor(() => expect(view.getByRole('radio', { name: 'Local AI' })).toBeChecked());
  expect(view.getByText('Local model controls')).toBeTruthy();
  expect(view.queryByLabelText('AI provider')).toBeNull();
  expect(saveTagAISettings).toHaveBeenCalledWith(expect.objectContaining({ mode: 'local' }), '');
});
it('turns AI off immediately without deleting the saved external configuration', async () => {
  const saved = {
    mode: 'external' as const,
    provider: 'claude' as const,
    model: 'saved-model',
    credentialId: 'saved-test-credential',
  };
  mockLoadSettings.mockResolvedValue(saved);
  jest.mocked(readTagAIKey).mockResolvedValue('test-only-credential');
  const onModeChange = jest.fn();
  const view = await render(
    <TagAISettings
      localModelControls={<Text>Local model controls</Text>}
      onModeChange={onModeChange}
    />
  );
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await fireEvent.press(view.getByRole('radio', { name: 'AI off' }));
  await waitFor(() => expect(view.getByRole('radio', { name: 'AI off' })).toBeChecked());
  expect(saveTagAISettings).toHaveBeenCalledWith({ ...saved, mode: 'off' }, '');
  expect(onModeChange).toHaveBeenLastCalledWith('off');
  expect(view.queryByText('Local model controls')).toBeNull();
  expect(view.queryByLabelText('AI provider')).toBeNull();
  expect(view.queryByLabelText('API key')).toBeNull();
  expect(view.queryByLabelText('Save AI settings')).toBeNull();
});
it('loads a saved off preference with both groups of model controls hidden', async () => {
  mockLoadSettings.mockResolvedValue({ mode: 'off', provider: 'openai', model: '' });
  const view = await render(
    <TagAISettings localModelControls={<Text>Local model controls</Text>} />
  );
  await waitFor(() => expect(view.getByRole('radio', { name: 'AI off' })).toBeChecked());
  expect(view.queryByText('Local model controls')).toBeNull();
  expect(view.queryByLabelText('AI provider')).toBeNull();
});

it('saves edits to a model using the existing protected key and flushes on blur', async () => {
  mockSaved = {
    mode: 'external',
    provider: 'claude',
    model: 'old-model',
    credentialId: 'saved-test-credential',
  };
  jest.mocked(readTagAIKey).mockResolvedValue('test-only-credential');
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await selectModel('Claude Haiku 5.5');
  await fireEvent(view.getByLabelText('API key'), 'blur');
  await waitFor(() =>
    expect(saveTagAISettings).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'claude-haiku-5-5', provider: 'claude' }),
      ''
    )
  );
});
it('keeps AI off when an older automatic external save finishes late', async () => {
  let finish!: () => void;
  const blocked = new Promise<void>((resolve) => {
    finish = resolve;
  });
  jest.mocked(saveTagAISettings).mockImplementationOnce(async (settings) => {
    await blocked;
    mockSaved = { ...settings, credentialId: 'saved-test-credential' };
  });
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await fireEvent.press(view.getByRole('radio', { name: 'External AI' }));
  await selectModel('GPT-6 Luna');
  await fireEvent.changeText(view.getByLabelText('API key'), 'test-only-credential');
  await act(() => jest.advanceTimersByTimeAsync(700));
  await fireEvent.press(view.getByRole('radio', { name: 'AI off' }));
  await act(async () => {
    finish();
    await blocked;
  });
  await waitFor(() => expect(mockSaved.mode).toBe('off'));
  expect(view.getByRole('radio', { name: 'AI off' })).toBeChecked();
});
it('flushes a complete pending edit when leaving settings', async () => {
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await fireEvent.press(view.getByRole('radio', { name: 'External AI' }));
  await selectModel('GPT-6 Luna');
  await fireEvent.changeText(view.getByLabelText('API key'), 'test-only-credential');
  await view.unmount();
  await waitFor(() =>
    expect(saveTagAISettings).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gpt-6-luna' }),
      'test-only-credential'
    )
  );
});

it.each([
  [
    'OpenAI',
    'https://developers.openai.com/api/docs/models',
    'https://platform.openai.com/api-keys',
  ],
  [
    'Claude',
    'https://platform.claude.com/docs/en/models/overview',
    'https://platform.claude.com/settings/keys',
  ],
  [
    'Gemini',
    'https://ai.google.dev/gemini-api/docs/models',
    'https://aistudio.google.com/api-keys',
  ],
])('opens model and API key help for the selected %s provider', async (provider, models, keys) => {
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await fireEvent.press(view.getByRole('radio', { name: 'External AI' }));
  await fireEvent.press(view.getByRole('radio', { name: provider }));
  await fireEvent.press(view.getByRole('link', { name: `View ${provider} model identifiers` }));
  expect(openExternalLink).toHaveBeenLastCalledWith(models);
  await fireEvent.press(view.getByRole('link', { name: `Get a ${provider} API key` }));
  expect(openExternalLink).toHaveBeenLastCalledWith(keys);
  expect(view.queryByText('Fill in the model and API key to enable this provider.')).toBeNull();
  expect(saveTagAISettings).not.toHaveBeenCalled();
});
it('shows a recoverable error when a help link cannot open', async () => {
  jest.mocked(openExternalLink).mockRejectedValueOnce(new Error('Unavailable'));
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await fireEvent.press(view.getByRole('radio', { name: 'External AI' }));
  await fireEvent.press(view.getByRole('link', { name: 'View OpenAI model identifiers' }));
  expect(view.getByText('Could not open this link.')).toBeTruthy();
  await fireEvent.press(view.getByRole('link', { name: 'View OpenAI model identifiers' }));
  expect(view.queryByText('Could not open this link.')).toBeNull();
});

it('removes a saved credential through the X inside the input without a text button', async () => {
  mockSaved = {
    mode: 'external',
    provider: 'claude',
    model: 'test-model',
    credentialId: 'saved-test-credential',
  };
  jest.mocked(readTagAIKey).mockResolvedValue('test-only-credential');
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  expect(view.queryByText('Remove API key')).toBeNull();
  await fireEvent.press(view.getByRole('button', { name: 'Remove API key' }));
  await waitFor(() => expect(removeTagAIKey).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(view.getByRole('radio', { name: 'Local AI' })).toBeChecked());
});
it('clears an unsaved input without removing another saved provider credential', async () => {
  mockSaved = {
    mode: 'external',
    provider: 'claude',
    model: 'test-model',
    credentialId: 'saved-test-credential',
  };
  jest.mocked(readTagAIKey).mockResolvedValue('test-only-credential');
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await fireEvent.press(view.getByRole('radio', { name: 'Gemini' }));
  await fireEvent.changeText(view.getByLabelText('API key'), 'test-draft-credential');
  await fireEvent.press(view.getByRole('button', { name: 'Clear API key' }));
  expect(view.getByLabelText('API key').props.value).toBe('');
  expect(removeTagAIKey).not.toHaveBeenCalled();
  expect(saveTagAISettings).not.toHaveBeenCalled();
});

it('shows only models for the selected provider without requiring typed identifiers', async () => {
  const view = await render(<TagAISettings />);
  await waitFor(() => expect(view.queryByLabelText('Loading AI settings')).toBeNull());
  await fireEvent.press(view.getByRole('radio', { name: 'External AI' }));
  await fireEvent.press(view.getByRole('button', { name: 'Select AI model' }));
  expect(view.getByRole('radio', { name: 'GPT-6 Luna' })).toBeTruthy();
  expect(view.queryByRole('radio', { name: 'Claude Haiku 5.5' })).toBeNull();
  await fireEvent.press(view.getByRole('radio', { name: 'Claude' }));
  await fireEvent.press(view.getByRole('button', { name: 'Select AI model' }));
  expect(view.getByRole('radio', { name: 'Claude Haiku 5.5' })).toBeTruthy();
  expect(view.queryByRole('radio', { name: 'GPT-6 Luna' })).toBeNull();
  expect(saveTagAISettings).not.toHaveBeenCalled();
});
