const BASE_TOP_PADDING = 30;

/** Height of the reader's header row (8pt margin + 44pt buttons), below the status bar. */
export const READER_HEADER_HEIGHT = 52;

/**
 * Top padding of the reader document: the reader fills the screen, so the text
 * starts below the status bar. The inset can be missing while a DOM component
 * hot-reloads with props from an older native bundle, so it never yields NaN.
 */
export function readerTopPadding(inset: number | undefined): number {
  return BASE_TOP_PADDING + (typeof inset === 'number' && inset > 0 ? inset : 0);
}
