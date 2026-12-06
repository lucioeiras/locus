import type { CSSProperties, ReactNode } from 'react';
import { highlightFill, type ArticleHighlight } from '@/lib/articleHighlights';
import type { ArticleReadingBlock, ArticleReadingInline } from '@/lib/library/types';

export type ArticleReaderBlocksProps = {
  blocks: ArticleReadingBlock[];
  highlights: ArticleHighlight[];
  isDark: boolean;
  linkColor: string;
  quoteBorder: string;
  codeBackground: string;
  fontSize: number;
  headingLineHeight: number;
  onOpenLink: (url: string) => Promise<void>;
};

type Context = Pick<
  ArticleReaderBlocksProps,
  'highlights' | 'isDark' | 'linkColor' | 'onOpenLink'
> & {
  cursor: { offset: number };
};

/** Splits a text node at highlight boundaries; offsets follow `readerPlainText`. */
function renderText(text: string, key: number, context: Context): ReactNode {
  const start = context.cursor.offset;
  const end = start + text.length;
  context.cursor.offset = end;
  const overlapping = context.highlights.filter((entry) => entry.start < end && entry.end > start);
  if (!overlapping.length) return text;
  const pieces: ReactNode[] = [];
  let position = start;
  for (const highlight of overlapping) {
    const from = Math.max(position, highlight.start);
    const to = Math.min(end, highlight.end);
    if (to <= from) continue;
    if (from > position) pieces.push(text.slice(position - start, from - start));
    pieces.push(
      <mark
        key={`${highlight.id}-${from}`}
        data-highlight-id={highlight.id}
        className="reader-highlight"
        style={{ '--hl': highlightFill(highlight.color, context.isDark) } as CSSProperties}
      >
        {text.slice(from - start, to - start)}
      </mark>
    );
    position = to;
  }
  if (position < end) pieces.push(text.slice(position - start));
  return <span key={key}>{pieces}</span>;
}

function renderInline(nodes: ArticleReadingInline[], context: Context): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === 'text') return renderText(node.text, index, context);
    const children = renderInline(node.children, context);
    if (node.type === 'strong') return <strong key={index}>{children}</strong>;
    if (node.type === 'emphasis') return <em key={index}>{children}</em>;
    if (node.type === 'code') return <code key={index}>{children}</code>;
    if (node.type === 'link' && /^https?:\/\//i.test(node.href)) {
      return (
        <a
          key={index}
          href={node.href}
          style={{ color: context.linkColor }}
          onClick={(event) => {
            event.preventDefault();
            // A selection ending over a link must not navigate away from the reader.
            if (!window.getSelection()?.isCollapsed) return;
            // A tap on highlighted link text selects the highlight instead.
            if ((event.target as Element).closest?.('mark[data-highlight-id]')) return;
            void context.onOpenLink(node.href);
          }}
        >
          {children}
        </a>
      );
    }
    return <span key={index}>{children}</span>;
  });
}

export function ArticleReaderBlocks({
  blocks,
  highlights,
  isDark,
  linkColor,
  quoteBorder,
  codeBackground,
  fontSize,
  headingLineHeight,
  onOpenLink,
}: ArticleReaderBlocksProps) {
  const context: Context = { highlights, isDark, linkColor, onOpenLink, cursor: { offset: 0 } };
  let textBlocks = 0;
  return (
    <>
      {blocks.map((block, index) => {
        if (block.type === 'image') {
          return block.src && /^https?:\/\//i.test(block.src) ? (
            <figure key={index}>
              <img src={block.src} alt={block.alt ?? ''} />
            </figure>
          ) : null;
        }
        // Text blocks are joined by one newline in `readerPlainText`.
        if (textBlocks++ > 0) context.cursor.offset += 1;
        const children = renderInline(block.children, context);
        if (block.type === 'heading') {
          const level = block.level ?? 2;
          const Heading = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4';
          return (
            <Heading
              key={index}
              data-reader-block=""
              style={{
                fontSize: Math.round(({ 1: 30, 2: 25, 3: 21, 4: 19 }[level] * fontSize) / 20),
                lineHeight: headingLineHeight,
              }}
            >
              {children}
            </Heading>
          );
        }
        if (block.type === 'blockquote') {
          return (
            <blockquote key={index} data-reader-block="" style={{ borderColor: quoteBorder }}>
              {children}
            </blockquote>
          );
        }
        if (block.type === 'code') {
          return (
            <pre
              key={index}
              data-reader-block=""
              style={{ backgroundColor: codeBackground, fontSize: Math.max(13, fontSize - 5) }}
            >
              {children}
            </pre>
          );
        }
        return (
          <p key={index} data-reader-block="">
            {block.type === 'listItem' ? (
              <span data-reader-skip="">{`${block.ordered ? `${index + 1}.` : '•'} `}</span>
            ) : null}
            {children}
          </p>
        );
      })}
    </>
  );
}
