import { assertTagRequestActive } from './tagCancellation';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import type { PreparedTagImage } from './tagProviders';

/** Native decoding applies EXIF orientation; re-encoding removes the source metadata. */
export async function prepareTagImages(
  images: readonly { uri: string }[],
  signal: AbortSignal
): Promise<PreparedTagImage[]> {
  const prepared: PreparedTagImage[] = [];
  for (const image of images.slice(0, 10)) {
    assertTagRequestActive(signal);
    const context = ImageManipulator.manipulate(image.uri);
    let decoded;
    let resized;
    let saved;
    try {
      decoded = await context.renderAsync();
      if (Math.max(decoded.width, decoded.height) > 1536) {
        context.resize(decoded.width >= decoded.height ? { width: 1536 } : { height: 1536 });
        resized = await context.renderAsync();
      }
      assertTagRequestActive(signal);
      saved = await (resized ?? decoded).saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.75,
        base64: true,
      });
      assertTagRequestActive(signal);
      if (!saved.base64 || saved.base64.length > 6_000_000) throw new Error('Image too large');
      prepared.push({ data: saved.base64, mimeType: 'image/jpeg' });
    } finally {
      // These are generated cache files only; never touch the user's original.
      if (saved?.uri) {
        try {
          new File(saved.uri).delete();
        } catch {}
      }
      resized?.release();
      decoded?.release();
      context.release();
    }
  }
  return prepared;
}
