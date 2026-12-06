export type ReaderSelectionState = {
  text: string;
  saving: boolean;
  feedback: 'saved' | 'error' | null;
  /** The highlight the selection covers exactly, when it was selected by a tap. */
  highlightId: string | null;
};

export const EMPTY_READER_SELECTION: ReaderSelectionState = {
  text: '',
  saving: false,
  feedback: null,
  highlightId: null,
};

function sameRange(left: Range | null, right: Range): boolean {
  return (
    !!left &&
    left.startContainer === right.startContainer &&
    left.startOffset === right.startOffset &&
    left.endContainer === right.endContainer &&
    left.endOffset === right.endOffset
  );
}

/** Owns only selections inside the article, never the action or feedback UI. */
export function createReaderSelection(
  root: HTMLElement,
  onChange: (state: ReaderSelectionState) => void,
  onSave: (text: string) => Promise<void>,
  matchHighlight?: (range: Range) => string | null
) {
  const document = root.ownerDocument;
  let state = { ...EMPTY_READER_SELECTION };
  let range: Range | null = null;
  let revision = 0;
  let disposed = false;
  let pending = false;
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

  const emit = (next: ReaderSelectionState) => {
    if (feedbackTimer !== undefined) clearTimeout(feedbackTimer);
    feedbackTimer = undefined;
    state = next;
    if (!disposed) onChange(next);
    if (!disposed && next.feedback === 'saved') {
      feedbackTimer = setTimeout(() => {
        emit({ ...state, feedback: null });
      }, 2500);
    }
  };
  const readSelection = () => {
    const selection = document.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return null;
    const current = selection.getRangeAt(0);
    if (!root.contains(current.startContainer) || !root.contains(current.endContainer)) return null;
    const text = selection.toString().trim();
    return text ? { text, range: current.cloneRange() } : null;
  };
  const selectionChanged = () => {
    const current = readSelection();
    if (current ? current.text === state.text && sameRange(range, current.range) : !state.text)
      return;
    revision++;
    range = current?.range ?? null;
    emit({
      text: current?.text ?? '',
      saving: pending,
      feedback: null,
      highlightId: current ? (matchHighlight?.(current.range) ?? null) : null,
    });
  };
  document.addEventListener('selectionchange', selectionChanged);
  emit({ ...EMPTY_READER_SELECTION });
  selectionChanged();

  return {
    async save() {
      if (disposed || pending || !state.text.trim()) return;
      const text = state.text;
      const savedRange = range?.cloneRange() ?? null;
      const savedRevision = revision;
      pending = true;
      emit({ ...state, saving: true, feedback: null });
      try {
        await onSave(text);
        if (disposed) return;
        // The user may select another passage while persistence is in progress.
        const current = readSelection();
        if (
          revision === savedRevision &&
          (!current || (savedRange && sameRange(savedRange, current.range)))
        ) {
          document.getSelection()?.removeAllRanges();
          range = null;
          emit({ text: '', saving: false, feedback: 'saved', highlightId: null });
        } else {
          emit({
            text: current?.text ?? '',
            saving: false,
            feedback: 'saved',
            highlightId: current ? (matchHighlight?.(current.range) ?? null) : null,
          });
        }
      } catch {
        if (disposed) return;
        if (
          !state.text &&
          savedRange &&
          root.contains(savedRange.startContainer) &&
          root.contains(savedRange.endContainer)
        ) {
          const selection = document.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(savedRange);
          range = savedRange;
          emit({ ...state, text, saving: false, feedback: 'error' });
        } else {
          emit({ ...state, saving: false, feedback: 'error' });
        }
      } finally {
        pending = false;
      }
    },
    dispose() {
      disposed = true;
      if (feedbackTimer !== undefined) clearTimeout(feedbackTimer);
      document.removeEventListener('selectionchange', selectionChanged);
    },
  };
}
