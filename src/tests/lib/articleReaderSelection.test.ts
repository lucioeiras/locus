/** @jest-environment jsdom */
import { createReaderSelection, type ReaderSelectionState } from '@/lib/articleReaderSelection';

let root: HTMLDivElement;
let changes: jest.Mock<void, [ReaderSelectionState]>;
let save: jest.Mock<Promise<void>, [string]>;
let controller: ReturnType<typeof createReaderSelection>;

function select(start: Node, from: number, end = start, to = start.textContent!.length) {
  const range = document.createRange();
  range.setStart(start, from);
  range.setEnd(end, to);
  const selection = document.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
}

beforeEach(() => {
  document.body.innerHTML =
    '<div id="content"><p>First <strong>formatted</strong> text\n</p><p>Second paragraph</p></div><button>Outside</button>';
  root = document.querySelector('#content')!;
  changes = jest.fn();
  save = jest.fn<Promise<void>, [string]>(async () => {});
  controller = createReaderSelection(root, changes, save);
});
afterEach(() => {
  controller.dispose();
  document.getSelection()?.removeAllRanges();
  jest.useRealTimers();
});

it('dismisses saved feedback after 2.5 seconds', async () => {
  jest.useFakeTimers();
  select(root.querySelector('strong')!.firstChild!, 0);
  await controller.save();
  expect(changes.mock.lastCall?.[0].feedback).toBe('saved');
  jest.advanceTimersByTime(2499);
  expect(changes.mock.lastCall?.[0].feedback).toBe('saved');
  jest.advanceTimersByTime(1);
  expect(changes.mock.lastCall?.[0].feedback).toBeNull();
});

it('restarts the confirmation timeout after saving another passage', async () => {
  jest.useFakeTimers();
  select(root.querySelector('strong')!.firstChild!, 0);
  await controller.save();
  jest.advanceTimersByTime(2000);
  select(root.querySelectorAll('p')[1].firstChild!, 0);
  await controller.save();
  jest.advanceTimersByTime(500);
  expect(changes.mock.lastCall?.[0].feedback).toBe('saved');
  jest.advanceTimersByTime(2000);
  expect(changes.mock.lastCall?.[0].feedback).toBeNull();
});

it('does not clear a newer selection when the previous feedback expires', async () => {
  jest.useFakeTimers();
  select(root.querySelector('strong')!.firstChild!, 0);
  await controller.save();
  select(root.querySelectorAll('p')[1].firstChild!, 0);
  jest.advanceTimersByTime(2500);
  expect(changes.mock.lastCall?.[0].text).toBe('Second paragraph');
});

it('cancels the feedback timeout on disposal', async () => {
  jest.useFakeTimers();
  select(root.querySelector('strong')!.firstChild!, 0);
  await controller.save();
  controller.dispose();
  changes.mockClear();
  jest.advanceTimersByTime(2500);
  expect(changes).not.toHaveBeenCalled();
});

it('captures partial text, including formatted text across paragraphs', async () => {
  const strong = root.querySelector('strong')!.firstChild!;
  const second = root.querySelectorAll('p')[1].firstChild!;
  select(strong, 3, second, 6);
  expect(changes.mock.lastCall?.[0].text).toBe('matted text\nSecond');
  await controller.save();
  expect(save).toHaveBeenCalledWith('matted text\nSecond');
  expect(document.getSelection()?.isCollapsed).toBe(true);
  expect(changes.mock.lastCall?.[0]).toEqual({
    text: '',
    saving: false,
    feedback: 'saved',
    highlightId: null,
  });
});

it('rejects empty, whitespace, outside and crossing selections', async () => {
  const first = root.querySelector('p')!.firstChild!;
  const outside = document.querySelector('button')!.firstChild!;
  select(first, 0, first, 0);
  await controller.save();
  select(first, 5, first, 6);
  await controller.save();
  select(outside, 0);
  await controller.save();
  select(first, 0, outside, 3);
  await controller.save();
  expect(save).not.toHaveBeenCalled();
});

it('hides the action after the selection is cleared', () => {
  select(root.querySelector('strong')!.firstChild!, 0);
  document.getSelection()?.removeAllRanges();
  document.dispatchEvent(new Event('selectionchange'));
  expect(changes.mock.lastCall?.[0].text).toBe('');
});

it('captures the passage before focus changes and blocks repeated saves', async () => {
  let finish!: () => void;
  save.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      })
  );
  select(root.querySelector('strong')!.firstChild!, 0);
  const pending = controller.save();
  document.getSelection()?.removeAllRanges();
  document.dispatchEvent(new Event('selectionchange'));
  await controller.save();
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith('formatted');
  finish();
  await pending;
});

it('preserves a new selection made while saving', async () => {
  let finish!: () => void;
  save.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      })
  );
  select(root.querySelector('strong')!.firstChild!, 0);
  const pending = controller.save();
  select(root.querySelectorAll('p')[1].firstChild!, 0);
  finish();
  await pending;
  expect(document.getSelection()?.toString()).toBe('Second paragraph');
  expect(changes.mock.lastCall?.[0].text).toBe('Second paragraph');
});

it('keeps the selected passage available for retry after failure', async () => {
  save.mockRejectedValueOnce(new Error('disk unavailable'));
  select(root.querySelector('strong')!.firstChild!, 0);
  await controller.save();
  expect(changes.mock.lastCall?.[0]).toEqual({
    text: 'formatted',
    saving: false,
    feedback: 'error',
    highlightId: null,
  });
  await controller.save();
  expect(save).toHaveBeenCalledTimes(2);
  expect(changes.mock.lastCall?.[0].feedback).toBe('saved');
});

it('removes the listener and ignores completion after disposal', async () => {
  let finish!: () => void;
  save.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      })
  );
  select(root.querySelector('strong')!.firstChild!, 0);
  const pending = controller.save();
  controller.dispose();
  changes.mockClear();
  select(root.querySelectorAll('p')[1].firstChild!, 0);
  finish();
  await pending;
  expect(changes).not.toHaveBeenCalled();
});

it('restores a lost selection after a save failure', async () => {
  let fail!: (error: Error) => void;
  save.mockImplementation(
    () =>
      new Promise<void>((_resolve, reject) => {
        fail = reject;
      })
  );
  select(root.querySelector('strong')!.firstChild!, 0);
  const pending = controller.save();
  document.getSelection()?.removeAllRanges();
  document.dispatchEvent(new Event('selectionchange'));
  fail(new Error('disk unavailable'));
  await pending;
  expect(document.getSelection()?.toString()).toBe('formatted');
  expect(changes.mock.lastCall?.[0].text).toBe('formatted');
});

it('reports which highlight the selection matches', () => {
  controller.dispose();
  const match = jest.fn((range: Range) => (range.toString() === 'formatted' ? 'h1' : null));
  controller = createReaderSelection(root, changes, save, match);
  select(root.querySelector('strong')!.firstChild!, 0);
  expect(changes.mock.lastCall?.[0]).toMatchObject({ text: 'formatted', highlightId: 'h1' });
  select(root.querySelectorAll('p')[1].firstChild!, 0);
  expect(changes.mock.lastCall?.[0]).toMatchObject({ highlightId: null });
  document.getSelection()?.removeAllRanges();
  document.dispatchEvent(new Event('selectionchange'));
  expect(changes.mock.lastCall?.[0]).toMatchObject({ text: '', highlightId: null });
});
