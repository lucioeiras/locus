/** @jest-environment jsdom */
import { act, type ReactNode } from 'react';
import { ArticleReaderBlocks } from '@/components/card/ArticleReaderBlocks';
import { highlightFill, type ArticleHighlight } from '@/lib/articleHighlights';
import type { ArticleReadingBlock } from '@/lib/library/types';

type Root = { render(node: ReactNode): void; unmount(): void };
// react-dom ships without type declarations in this project.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createRoot } = require('react-dom/client') as { createRoot(element: Element): Root };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const blocks: ArticleReadingBlock[] = [
  {
    type: 'paragraph',
    children: [
      { type: 'text', text: 'Ab ' },
      {
        type: 'link',
        href: 'https://x.test',
        children: [{ type: 'strong', children: [{ type: 'text', text: 'cd' }] }],
      },
    ],
  },
  { type: 'image', src: 'https://x.test/a.png', children: [] },
  { type: 'listItem', children: [{ type: 'text', text: 'Ef' }] },
];

const highlight = (start: number, end: number, text: string): ArticleHighlight => ({
  id: 'h1',
  color: 'yellow',
  start,
  end,
  text,
  createdAt: '',
});

let container: HTMLDivElement;
let root: Root;
const onOpenLink = jest.fn(async () => {});

function render(highlights: ArticleHighlight[], isDark = false) {
  act(() =>
    root.render(
      <ArticleReaderBlocks
        blocks={blocks}
        highlights={highlights}
        isDark={isDark}
        codeBackground="#eee"
        linkColor="#00f"
        quoteBorder="#999"
        fontSize={20}
        headingLineHeight={1.35}
        onOpenLink={onOpenLink}
      />
    )
  );
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  onOpenLink.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.getSelection()?.removeAllRanges();
});

it('marks text blocks and keeps list bullets out of the text', () => {
  render([]);
  expect(container.querySelectorAll('[data-reader-block]')).toHaveLength(2);
  expect(container.querySelector('[data-reader-skip]')!.textContent).toBe('• ');
});

it('paints highlights across formatting and blocks', () => {
  render([highlight(1, 7, 'b cd\nE')]);
  const marks = [...container.querySelectorAll<HTMLElement>('mark[data-highlight-id="h1"]')];
  expect(marks.map((mark) => mark.textContent).join('')).toBe('b cdE');
  expect(container.querySelector('strong mark')).not.toBeNull();
  expect(marks[0].style.getPropertyValue('--hl')).toBe(highlightFill('yellow', false));
  expect(container.querySelector('a')!.textContent).toBe('cd');
});

it('uses the dark fill in dark mode', () => {
  render([highlight(0, 2, 'Ab')], true);
  expect(container.querySelector<HTMLElement>('mark')!.style.getPropertyValue('--hl')).toBe(
    highlightFill('yellow', true)
  );
});

it('opens links outside highlights but not links inside them', () => {
  render([]);
  act(() => container.querySelector('strong')!.click());
  expect(onOpenLink).toHaveBeenCalledWith('https://x.test');
  onOpenLink.mockClear();
  render([highlight(3, 5, 'cd')]);
  act(() => container.querySelector('mark')!.click());
  expect(onOpenLink).not.toHaveBeenCalled();
});
