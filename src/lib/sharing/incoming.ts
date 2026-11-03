import type { SharePayload } from 'expo-sharing';
import type { PickedImageAsset, PickedPdfAsset } from '@/lib/library/storage';

export type IncomingCard =
  | { kind: 'link'; url: string; title?: string }
  | { kind: 'note'; text: string }
  | { kind: 'image'; asset: PickedImageAsset }
  | { kind: 'pdf'; asset: PickedPdfAsset };

function fileNameFromUri(uri: string): string | undefined {
  const lastSegment = uri.split(/[/?#]/).filter(Boolean).at(-1);
  if (!lastSegment) return undefined;
  try {
    return decodeURIComponent(lastSegment);
  } catch {
    return lastSegment;
  }
}

export function cardFromPayload(payload: SharePayload): IncomingCard | null {
  const value = payload.value.trim();
  if (!value) return null;

  if (
    payload.shareType === 'image' ||
    (payload.shareType === 'file' && payload.mimeType?.startsWith('image/'))
  ) {
    return {
      kind: 'image',
      asset: {
        uri: value,
        fileName: fileNameFromUri(value),
        mimeType: payload.mimeType,
      },
    };
  }

  if (
    payload.shareType === 'file' &&
    (payload.mimeType === 'application/pdf' || /\.pdf(?:[?#]|$)/i.test(value))
  ) {
    return {
      kind: 'pdf',
      asset: {
        uri: value,
        fileName: fileNameFromUri(value),
        mimeType: 'application/pdf',
      },
    };
  }

  if (payload.shareType === 'url' || payload.shareType === 'text') {
    const match = value.match(/https?:\/\/[^\s<>]+/i);
    if (match) {
      const url = match[0].replace(/[),.;!?]+$/, '');
      const title = value.replace(match[0], '').trim();
      return { kind: 'link', url, title: title || undefined };
    }
    return { kind: 'note', text: value };
  }

  return null;
}
