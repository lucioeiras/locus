/**
 * Maps between DOM ranges in the reader and offsets in `readerPlainText`.
 * Text blocks carry `data-reader-block`; decorations such as list bullets carry
 * `data-reader-skip`. Blocks are joined by one newline, as in `readerPlainText`.
 */
type Segment = { node: Text; start: number; length: number };

function textSegments(root: HTMLElement): Segment[] {
  const segments: Segment[] = [];
  let offset = 0;
  root.querySelectorAll<HTMLElement>('[data-reader-block]').forEach((block, index) => {
    if (index > 0) offset += 1;
    const walker = block.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.parentElement?.closest('[data-reader-skip]')
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const length = node.textContent?.length ?? 0;
      segments.push({ node: node as Text, start: offset, length });
      offset += length;
    }
  });
  return segments;
}

export function offsetsFromRange(
  root: HTMLElement,
  range: Range
): { start: number; end: number } | null {
  let start = Infinity;
  let end = -Infinity;
  for (const segment of textSegments(root)) {
    if (!range.intersectsNode(segment.node)) continue;
    const from = segment.node === range.startContainer ? range.startOffset : 0;
    const to = segment.node === range.endContainer ? range.endOffset : segment.length;
    if (to <= from) continue;
    start = Math.min(start, segment.start + from);
    end = Math.max(end, segment.start + to);
  }
  return end > start ? { start, end } : null;
}

export function rangeFromOffsets(root: HTMLElement, start: number, end: number): Range | null {
  const segments = textSegments(root);
  const first = segments.find(
    (segment) => start < segment.start + segment.length && end > segment.start
  );
  const last = [...segments]
    .reverse()
    .find((segment) => end > segment.start && start < segment.start + segment.length);
  if (!first || !last) return null;
  const range = root.ownerDocument.createRange();
  range.setStart(first.node, Math.max(0, start - first.start));
  range.setEnd(last.node, Math.min(last.length, end - last.start));
  return range;
}

/** A tap on a painted highlight selects all of it, so it can be saved as a note. */
export function selectHighlightAt(
  root: HTMLElement,
  target: Node,
  highlights: readonly { id: string; start: number; end: number }[]
): boolean {
  const element = target instanceof Element ? target : target.parentElement;
  const mark = element?.closest<HTMLElement>('mark[data-highlight-id]');
  if (!mark || !root.contains(mark)) return false;
  const selection = root.ownerDocument.getSelection();
  if (!selection || !selection.isCollapsed) return false;
  const highlight = highlights.find((entry) => entry.id === mark.dataset.highlightId);
  const range = highlight && rangeFromOffsets(root, highlight.start, highlight.end);
  if (!range) return false;
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}
