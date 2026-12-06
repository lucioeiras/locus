/** @jest-environment jsdom */
import { offsetsFromRange, rangeFromOffsets } from '@/lib/articleHighlightDom';

let root: HTMLDivElement;

function range(start: Node, from: number, end: Node, to: number) {
  const value = document.createRange();
  value.setStart(start, from);
  value.setEnd(end, to);
  return value;
}

beforeEach(() => {
  document.body.innerHTML =
    '<div id="root"><header><h1>T</h1></header>' +
    '<p data-reader-block>Ab <strong>cd</strong></p>' +
    '<figure></figure>' +
    '<p data-reader-block><span data-reader-skip>• </span>Ef</p></div>';
  root = document.querySelector('#root')!;
});

const first = () => root.querySelector('p')!.firstChild!;
const strong = () => root.querySelector('strong')!.firstChild!;
const ef = () => root.querySelectorAll('p')[1].lastChild!;

describe('offsetsFromRange', () => {
  it('maps a range across formatting', () => {
    expect(offsetsFromRange(root, range(first(), 1, strong(), 1))).toEqual({ start: 1, end: 4 });
  });

  it('clips a range that starts in the title', () => {
    const title = root.querySelector('h1')!.firstChild!;
    expect(offsetsFromRange(root, range(title, 0, ef(), 1))).toEqual({ start: 0, end: 7 });
  });

  it('returns null for ranges outside text blocks', () => {
    const title = root.querySelector('h1')!.firstChild!;
    expect(offsetsFromRange(root, range(title, 0, title, 1))).toBeNull();
    const bullet = root.querySelector('[data-reader-skip]')!.firstChild!;
    expect(offsetsFromRange(root, range(bullet, 0, bullet, 2))).toBeNull();
  });

  it('ignores how text is split into marks', () => {
    root.querySelector('p')!.innerHTML = 'A<mark>b </mark><strong><mark>c</mark>d</strong>';
    const mark = root.querySelector('mark')!.firstChild!;
    const strongMark = root.querySelector('strong mark')!.firstChild!;
    expect(offsetsFromRange(root, range(mark, 0, strongMark, 1))).toEqual({ start: 1, end: 4 });
  });
});

describe('rangeFromOffsets', () => {
  it('builds ranges that read back the same text and offsets', () => {
    expect(rangeFromOffsets(root, 1, 4)!.toString()).toBe('b c');
    expect(rangeFromOffsets(root, 6, 8)!.toString()).toBe('Ef');
    expect(offsetsFromRange(root, rangeFromOffsets(root, 1, 4)!)).toEqual({ start: 1, end: 4 });
    expect(offsetsFromRange(root, rangeFromOffsets(root, 2, 7)!)).toEqual({ start: 2, end: 7 });
  });

  it('returns null for offsets past the text', () => {
    expect(rangeFromOffsets(root, 20, 30)).toBeNull();
  });
});
