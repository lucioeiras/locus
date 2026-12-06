import { BoardAddMenu } from '@/components/board/BoardAddMenu';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

const mockPickMedia = jest.fn();
const mockPickPdf = jest.fn();
const mockRequestRecordingPermission = jest.fn();
const mockSetAudioMode = jest.fn();
const mockRecorder = {
  getStatus: jest.fn(),
  prepareToRecordAsync: jest.fn(),
  record: jest.fn(),
  stop: jest.fn(),
  uri: 'file:///recording.m4a',
};

jest.mock('expo-audio', () => ({
  AudioModule: {
    requestRecordingPermissionsAsync: () => mockRequestRecordingPermission(),
  },
  RecordingPresets: { HIGH_QUALITY: {} },
  setAudioModeAsync: (...params: unknown[]) => mockSetAudioMode(...params),
  useAudioRecorder: () => mockRecorder,
  useAudioRecorderState: () => mockRecorder.getStatus(),
}));

jest.mock('expo-file-system', () => ({
  File: { pickFileAsync: (...params: unknown[]) => mockPickPdf(...params) },
}));

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...params: unknown[]) => mockPickMedia(...params),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockRecorder.getStatus.mockReturnValue({ isRecording: false, durationMillis: 0 });
  mockSetAudioMode.mockResolvedValue(undefined);
});

async function renderMenu() {
  const onClose = jest.fn();
  const onCapture = jest.fn();
  await render(
    <BoardAddMenu top={8} bottom={136} input={null} onClose={onClose} onCapture={onCapture} />
  );
  return { onClose, onCapture };
}

it('orders the capture choices from top to bottom and dismisses when tapped outside', async () => {
  const { onClose, onCapture } = await renderMenu();
  expect(screen.getAllByRole('menuitem').map((option) => option.props.accessibilityLabel)).toEqual([
    'Game',
    'TV Show',
    'Movie',
    'Music',
    'Book',
    'Record audio',
    'PDF',
    'Photos and videos',
    'Link',
    'Note, quote or to-do',
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Close add menu' }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onCapture).not.toHaveBeenCalled();
});

it.each([
  ['Note, quote or to-do', 'note'],
  ['Link', 'link'],
  ['Book', 'book'],
  ['Music', 'music'],
  ['Movie', 'movie'],
  ['TV Show', 'tvshow'],
  ['Game', 'game'],
])('opens the appropriate form for %s', async (label, item) => {
  const { onCapture } = await renderMenu();
  await fireEvent.press(screen.getByRole('menuitem', { name: label }));
  expect(onCapture).toHaveBeenCalledWith({ item });
});

it('keeps the PDF choice available after cancellation and forwards a file on retry', async () => {
  const { onCapture } = await renderMenu();
  mockPickPdf.mockResolvedValueOnce({ canceled: true });
  mockPickPdf.mockResolvedValueOnce({
    canceled: false,
    result: { uri: 'file:///sample.pdf', name: 'sample.pdf' },
  });
  await fireEvent.press(screen.getByRole('menuitem', { name: 'PDF' }));
  expect(onCapture).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('menuitem', { name: 'PDF' }));
  expect(mockPickPdf).toHaveBeenLastCalledWith({ mimeTypes: ['application/pdf'] });
  expect(onCapture).toHaveBeenCalledWith({
    item: 'pdf',
    pdfAsset: { uri: 'file:///sample.pdf', fileName: 'sample.pdf' },
  });
});

it('rejects a mixed media selection and then opens the form for a single video', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const { onCapture } = await renderMenu();
    const video = { type: 'video', uri: 'file:///clip.mp4', fileName: 'clip.mp4', fileSize: 123 };
    mockPickMedia.mockResolvedValueOnce({
      canceled: false,
      assets: [video, { type: 'image', uri: 'file:///photo.jpg' }],
    });
    mockPickMedia.mockResolvedValueOnce({ canceled: false, assets: [video] });
    await fireEvent.press(screen.getByRole('menuitem', { name: 'Photos and videos' }));
    expect(alert).toHaveBeenCalledWith('Select images or one video', expect.any(String));
    expect(onCapture).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('menuitem', { name: 'Photos and videos' }));
    expect(onCapture).toHaveBeenCalledWith({
      item: 'video',
      videoAsset: { uri: video.uri, fileName: video.fileName, fileSize: video.fileSize },
    });
  } finally {
    alert.mockRestore();
  }
});

it('keeps the menu open during audio capture and forwards the stopped recording', async () => {
  const { onCapture } = await renderMenu();
  mockRequestRecordingPermission.mockResolvedValue({ granted: true });
  mockRecorder.record.mockImplementationOnce(() => {
    mockRecorder.getStatus.mockReturnValue({ isRecording: true, durationMillis: 2300 });
  });
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Record audio' }));
  expect(mockRecorder.record).toHaveBeenCalledTimes(1);
  expect(onCapture).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Stop audio recording' }));
  expect(mockRecorder.stop).toHaveBeenCalledTimes(1);
  expect(onCapture).toHaveBeenCalledWith({
    item: 'audio',
    audioAsset: expect.objectContaining({ uri: mockRecorder.uri, durationMs: 2300 }),
  });
});
