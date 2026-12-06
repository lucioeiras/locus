import { transcribeAudio } from '@/lib/ai/transcribeAudio';
import { loadTagAISettings } from '@/lib/ai/tagSettings';

const mockInitWhisper = jest.fn();
const mockConvert = jest.fn();
const mockListeners = new Set<() => void>();
jest.mock('whisper.rn', () => ({ initWhisper: (...args: unknown[]) => mockInitWhisper(...args) }));
jest.mock('@/../modules/locus-audio-transcription/src/LocusAudioTranscriptionModule', () => ({
  __esModule: true,
  default: { convertToWav: (...args: unknown[]) => mockConvert(...args) },
}));
jest.mock('@/lib/ai/localModelManager', () => ({
  whisperModelManager: {
    isModelDownloaded: () => true,
    getModelFile: () => ({ uri: 'file:///model.bin' }),
  },
}));
jest.mock('@/lib/ai/tagSettings', () => ({
  loadTagAISettings: jest.fn(),
  subscribeTagAISettings: (listener: () => void) => {
    mockListeners.add(listener);
    return () => {
      mockListeners.delete(listener);
    };
  },
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class {
    uri = 'file:///cache/transcription.wav';
    exists = false;
    delete = jest.fn();
  },
}));
beforeEach(() => {
  jest.clearAllMocks();
  mockListeners.clear();
  mockConvert.mockResolvedValue('file:///cache/transcription.wav');
  jest
    .mocked(loadTagAISettings)
    .mockResolvedValue({ mode: 'local', provider: 'openai', model: '' });
});
it('does not invoke native conversion or Whisper while AI is off', async () => {
  jest.mocked(loadTagAISettings).mockResolvedValue({ mode: 'off', provider: 'openai', model: '' });
  await expect(transcribeAudio('file:///audio.m4a')).rejects.toThrow('AI is turned off');
  expect(mockConvert).not.toHaveBeenCalled();
  expect(mockInitWhisper).not.toHaveBeenCalled();
});
it('stops an active transcription and discards its result when AI is switched off', async () => {
  let finish!: (value: { result: string }) => void;
  const result = new Promise<{ result: string }>((resolve) => {
    finish = resolve;
  });
  const stop = jest.fn(async () => {
    finish({ result: 'late result' });
  });
  const release = jest.fn();
  let started!: () => void;
  const ready = new Promise<void>((resolve) => {
    started = resolve;
  });
  mockInitWhisper.mockResolvedValue({
    transcribe: () => {
      started();
      return { promise: result, stop };
    },
    release,
  });
  const pending = transcribeAudio('file:///audio.m4a');
  await ready;
  jest.mocked(loadTagAISettings).mockResolvedValue({ mode: 'off', provider: 'openai', model: '' });
  mockListeners.forEach((listener) => listener());
  await expect(pending).rejects.toThrow('AI is turned off');
  expect(stop).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
  expect(mockListeners.size).toBe(0);
});
