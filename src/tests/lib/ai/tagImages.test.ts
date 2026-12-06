import { prepareTagImages } from '@/lib/ai/tagImages';
import { ImageManipulator } from 'expo-image-manipulator';

const mockDelete = jest.fn();
jest.mock('expo-file-system', () => ({ File: jest.fn(() => ({ delete: mockDelete })) }));
jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: 'jpeg' },
}));

it.each([
  [3000, 2000, { width: 1536 }],
  [1200, 2400, { height: 1536 }],
  [800, 600, null],
])(
  'bounds a %s × %s image, preserves the original and removes generated files',
  async (width, height, resize) => {
    const saveAsync = jest
      .fn()
      .mockResolvedValue({ uri: 'file:///generated.jpg', base64: 'test-image-bytes' });
    const decoded = { width, height, saveAsync, release: jest.fn() };
    const context = {
      resize: jest.fn(),
      renderAsync: jest.fn().mockResolvedValue(decoded),
      release: jest.fn(),
    };
    jest.mocked(ImageManipulator.manipulate).mockReturnValue(context as never);
    const result = await prepareTagImages(
      [{ uri: 'file:///original.heic' }],
      new AbortController().signal
    );
    expect(result).toEqual([{ data: 'test-image-bytes', mimeType: 'image/jpeg' }]);
    expect(context.resize.mock.calls).toEqual(resize ? [[resize]] : []);
    expect(saveAsync).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.75, base64: true });
    expect(context.release).toHaveBeenCalled();
    expect(mockDelete).toHaveBeenCalled();
  }
);
it('does not decode an image after cancellation', async () => {
  jest.mocked(ImageManipulator.manipulate).mockClear();
  const controller = new AbortController();
  controller.abort();
  await expect(
    prepareTagImages([{ uri: 'file:///image.jpg' }], controller.signal)
  ).rejects.toThrow();
  expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
});
