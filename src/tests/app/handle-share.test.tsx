import { fireEvent, render } from '@testing-library/react-native';
import { Alert, Pressable, Text, View } from 'react-native';
import type { SharePayload } from 'expo-sharing';
import HandleShareScreen from '@/app/handle-share';

const mockDismissAll = jest.fn();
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
    dismissAll: (...args: unknown[]) => mockDismissAll(...args),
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

it('clears a completed share and returns to the board', async () => {
  const view = await render(<HandleShareScreen />);
  await fireEvent.press(view.getByText('Back to board'));
  expect(mockClearSharedPayloads).toHaveBeenCalledTimes(1);
  expect(mockDismissAll).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith('/(tabs)/board');
});

it('processes two images and two PDFs, indicates unsupported items and clears only on completion', async () => {
  mockPayloads = [
    { shareType: 'image', value: 'file:///one.jpg' },
    { shareType: 'file', mimeType: 'unknown/type', value: 'file:///unknown' },
    { shareType: 'image', value: 'file:///two.jpg' },
    { shareType: 'file', mimeType: 'application/pdf', value: 'file:///one.pdf' },
    { shareType: 'file', mimeType: 'application/pdf', value: 'file:///two.pdf' },
  ];
  const view = await render(<HandleShareScreen />);
  expect(view.getByText('1 shared item(s) are unsupported and cannot be imported.')).toBeTruthy();
  for (const uri of ['file:///one.jpg', 'file:///two.jpg', 'file:///one.pdf', 'file:///two.pdf']) {
    await fireEvent.press(view.getByLabelText('Open shared item'));
    expect(view.getByText(uri)).toBeTruthy();
    await fireEvent.press(view.getByLabelText('Save incoming'));
    expect(mockClearSharedPayloads).not.toHaveBeenCalled();
  }
  expect(view.getByText('Shared items processed')).toBeTruthy();
  await fireEvent.press(view.getByLabelText('Back to board'));
  expect(mockClearSharedPayloads).toHaveBeenCalledTimes(1);
});

it('preserves the current item on save failure and lets the user skip explicitly', async () => {
  mockPayloads = [
    { shareType: 'text', value: 'First note' },
    { shareType: 'text', value: 'Second note' },
  ];
  const view = await render(<HandleShareScreen />);
  await fireEvent.press(view.getByLabelText('Open shared item'));
  mockSaveFails = true;
  await fireEvent.press(view.getByLabelText('Save incoming'));
  expect(view.getByText('First note')).toBeTruthy();
  expect(mockClearSharedPayloads).not.toHaveBeenCalled();
  await fireEvent.press(view.getByLabelText('Close incoming'));
  await fireEvent.press(view.getByLabelText('Skip shared item'));
  await fireEvent.press(view.getByLabelText('Open shared item'));
  expect(view.getByText('Second note')).toBeTruthy();
});

it('requires confirmation before discarding the remainder', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockPayloads = [{ shareType: 'text', value: 'Note' }];
  const view = await render(<HandleShareScreen />);
  await fireEvent.press(view.getByLabelText('Discard remaining shared items'));
  expect(mockClearSharedPayloads).not.toHaveBeenCalled();
  const actions = alert.mock.calls[0][2]!;
  actions.find((action) => action.style === 'destructive')!.onPress!();
  expect(mockClearSharedPayloads).toHaveBeenCalledTimes(1);
  alert.mockRestore();
});

it('blocks saving into a different library without losing the batch', async () => {
  mockPayloads = [{ shareType: 'text', value: 'Note' }];
  const view = await render(<HandleShareScreen />);
  mockSource = 'other';
  await view.rerender(<HandleShareScreen />);
  await fireEvent.press(view.getByLabelText('Open shared item'));
  expect(view.queryByLabelText('Save incoming')).toBeNull();
  expect(mockClearSharedPayloads).not.toHaveBeenCalled();
  mockSource = 'local';
  await view.rerender(<HandleShareScreen />);
  await fireEvent.press(view.getByLabelText('Open shared item'));
  expect(view.getByText('Note')).toBeTruthy();
});
