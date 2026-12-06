import { act, fireEvent, render } from '@testing-library/react-native';
import { NewImageModal } from '@/components/modals/NewImageModal';
import { generateAutoTagsAsync } from '@/lib/tags/autoTags';

const mockGetTags = jest.fn(() => []);
const mockAddImage = jest.fn();
// The related cards picker in add forms reads library state and search.
const mockRelatedCardsLibrary = {
  state: { status: 'loading' as const },
  searchItems: () => [],
  setRelatedItems: () => Promise.resolve(),
};
jest.mock('@/hooks/useLibrary', () => {
  const hooks = {
    useLibrary: () => ({
      ...mockRelatedCardsLibrary,
      addImage: mockAddImage,
      getTags: mockGetTags,
    }),
  };
  return { ...hooks, useLibraryData: hooks.useLibrary, useLibrarySearchActions: hooks.useLibrary };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/lib/ai/tagSettings', () => ({ subscribeTagAISettings: () => () => {} }));
jest.mock('@/lib/tags/autoTags', () => ({
  generateAutoTagsAsync: jest.fn(),
  isGibberishOrMachineId: () => true,
  normalizeTag: (tag: string) => tag.toLowerCase(),
}));
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(generateAutoTagsAsync).mockResolvedValue(['plants']);
  mockAddImage.mockResolvedValue({ id: 'image-1', type: 'image' });
});
afterEach(() => jest.useRealTimers());

it('automatically analyzes selected images without a title or note', async () => {
  const images = [{ uri: 'file:///first.jpg' }, { uri: 'file:///second.jpg' }];
  const view = await render(
    <NewImageModal visible imageAsset={images[0]} imageAssets={images} onClose={jest.fn()} />
  );
  await act(() => jest.advanceTimersByTimeAsync(400));
  expect(generateAutoTagsAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'image',
      title: '',
      note: '',
      images,
    })
  );
  expect(view.getByText('plants')).toBeTruthy();
});
it('discards a response when the selected image changes', async () => {
  let finish!: (tags: string[]) => void;
  jest.mocked(generateAutoTagsAsync).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const onClose = jest.fn();
  const view = await render(
    <NewImageModal visible imageAsset={{ uri: 'file:///first.jpg' }} onClose={onClose} />
  );
  await act(() => jest.advanceTimersByTimeAsync(400));
  await view.rerender(
    <NewImageModal visible imageAsset={{ uri: 'file:///second.jpg' }} onClose={onClose} />
  );
  await act(() => {
    finish(['obsolete']);
  });
  expect(view.queryByText('obsolete')).toBeNull();
});
it('does not restore a removed suggestion after an automatic update', async () => {
  const view = await render(
    <NewImageModal visible imageAsset={{ uri: 'file:///first.jpg' }} onClose={jest.fn()} />
  );
  await act(() => jest.advanceTimersByTimeAsync(400));
  await fireEvent.press(view.getByLabelText('Tag plants'));
  await fireEvent.changeText(view.getByPlaceholderText('Add a title to this image'), 'A plant');
  await act(() => jest.advanceTimersByTimeAsync(400));
  expect(view.queryByText('plants')).toBeNull();
});
it('keeps manual tags when saved before the model responds', async () => {
  let finish!: (tags: string[]) => void;
  jest.mocked(generateAutoTagsAsync).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const image = { uri: 'file:///first.jpg' };
  const view = await render(<NewImageModal visible imageAsset={image} onClose={jest.fn()} />);
  await act(() => jest.advanceTimersByTimeAsync(400));
  await fireEvent.changeText(view.getByPlaceholderText('Add tags here...'), 'manual ');
  await fireEvent.press(view.getByLabelText('Save image'));
  await act(() => {
    finish(['late']);
  });
  expect(mockAddImage).toHaveBeenCalledWith(
    image,
    expect.objectContaining({ tags: ['manual'], autoTags: undefined })
  );
  expect(view.queryByText('late')).toBeNull();
});
