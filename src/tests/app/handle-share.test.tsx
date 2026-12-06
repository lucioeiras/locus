import { fireEvent, render } from '@testing-library/react-native';
import { Pressable, Text, View } from 'react-native';
import type { SharePayload } from 'expo-sharing';
import HandleShareScreen from '@/app/handle-share';

const mockReplace = jest.fn();
const mockClearSharedPayloads = jest.fn();
let mockPayloads: SharePayload[] = [];
let mockSource = 'local';
let mockSaveFails = false;

function mockForm(props: {
  visible: boolean;
  onSaved?: () => void;
  onClose: () => void;
  shareProgress?: string;
  imageAsset?: { uri: string };
  pdfAsset?: { uri: string };
  initialText?: string;
  initialUrl?: string;
}) {
  if (!props.visible) return null;
  return (
    <View>
      <Text>{props.shareProgress}</Text>
      <Text>
        {props.imageAsset?.uri ?? props.pdfAsset?.uri ?? props.initialText ?? props.initialUrl}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Save incoming"
        onPress={() => {
          if (!mockSaveFails) {
            props.onSaved?.();
            props.onClose();
          }
        }}
      >
        <Text>Save</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close incoming"
        onPress={props.onClose}
      >
        <Text>Close</Text>
      </Pressable>
    </View>
  );
}
jest.mock('@/components/modals/NewImageModal', () => ({
  NewImageModal: (props: Parameters<typeof mockForm>[0]) => mockForm(props),
}));
jest.mock('@/components/modals/NewPdfModal', () => ({
  NewPdfModal: (props: Parameters<typeof mockForm>[0]) => mockForm(props),
}));
jest.mock('@/components/modals/NewNoteModal', () => ({
  NewNoteModal: (props: Parameters<typeof mockForm>[0]) => mockForm(props),
}));
jest.mock('@/components/modals/NewLinkModal', () => ({
  NewLinkModal: (props: Parameters<typeof mockForm>[0]) => mockForm(props),
}));
jest.mock('@/hooks/useLibrary', () => {
  const hooks = { useLibrary: () => ({ source: { kind: mockSource } }) };
  return { ...hooks, useLibraryData: hooks.useLibrary, useLibrarySearchActions: hooks.useLibrary };
});
jest.mock('@/lib/library/storage', () => ({
  getSourceId: (source: { kind: string }) => source.kind,
}));
jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
  },
}));
jest.mock('expo-sharing', () => ({
  useIncomingShare: () => ({
    sharedPayloads: mockPayloads,
    clearSharedPayloads: mockClearSharedPayloads,
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockPayloads = [];
  mockSource = 'local';
  mockSaveFails = false;
});

it('returns to the board when no content was shared', async () => {
  const view = await render(<HandleShareScreen />);
  await fireEvent.press(view.getByText('Back to board'));
  expect(mockClearSharedPayloads).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/board');
});

it('opens each supported shared item directly and returns after the last save', async () => {
  mockPayloads = [
    { shareType: 'image', value: 'file:///one.jpg' },
    { shareType: 'file', mimeType: 'unknown/type', value: 'file:///unknown' },
    { shareType: 'image', value: 'file:///two.jpg' },
    { shareType: 'file', mimeType: 'application/pdf', value: 'file:///one.pdf' },
    { shareType: 'file', mimeType: 'application/pdf', value: 'file:///two.pdf' },
  ];
  const view = await render(<HandleShareScreen />);
  expect(view.getByText('file:///one.jpg')).toBeTruthy();
  for (const uri of ['file:///one.jpg', 'file:///two.jpg', 'file:///one.pdf', 'file:///two.pdf']) {
    expect(view.getByText(uri)).toBeTruthy();
    await fireEvent.press(view.getByLabelText('Save incoming'));
    if (uri !== 'file:///two.pdf') expect(mockClearSharedPayloads).not.toHaveBeenCalled();
  }
  expect(mockClearSharedPayloads).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/board');
});

it('deduplicates the URL and text representations of one shared tweet', async () => {
  mockPayloads = [
    { shareType: 'url', value: 'https://x.com/example/status/123' },
    { shareType: 'text', value: 'https://x.com/example/status/123' },
  ];
  const view = await render(<HandleShareScreen />);
  expect(view.queryByText(/Shared item \d+ of \d+/)).toBeNull();
  await fireEvent.press(view.getByLabelText('Save incoming'));
  expect(mockClearSharedPayloads).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/board');
});

it('preserves the current item on save failure and lets the user skip explicitly', async () => {
  mockPayloads = [
    { shareType: 'text', value: 'First note' },
    { shareType: 'text', value: 'Second note' },
  ];
  const view = await render(<HandleShareScreen />);
  mockSaveFails = true;
  await fireEvent.press(view.getByLabelText('Save incoming'));
  expect(view.getByText('First note')).toBeTruthy();
  expect(mockClearSharedPayloads).not.toHaveBeenCalled();
  await fireEvent.press(view.getByLabelText('Close incoming'));
  expect(mockClearSharedPayloads).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/board');
});

it('blocks saving into a different library without losing the batch', async () => {
  mockPayloads = [{ shareType: 'text', value: 'Note' }];
  const view = await render(<HandleShareScreen />);
  mockSource = 'other';
  await view.rerender(<HandleShareScreen />);
  expect(view.queryByLabelText('Save incoming')).toBeNull();
  expect(mockClearSharedPayloads).not.toHaveBeenCalled();
  mockSource = 'local';
  await view.rerender(<HandleShareScreen />);
  expect(view.getByText('Note')).toBeTruthy();
});
