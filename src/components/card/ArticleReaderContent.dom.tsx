'use dom';

import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { useDOMImperativeHandle, type DOMProps, type DOMImperativeFactory } from 'expo/dom';
import { Asset } from 'expo-asset';
import type { ArticleReadingBlock, ArticleReadingInline } from '@/lib/library/types';
import type { ArticleReaderPreferences } from '@/lib/articleReaderPreferences';
import './ArticleReaderContent.css';
import { createReaderSelection, type ReaderSelectionState } from '@/lib/articleReaderSelection';

const sansFont = Asset.fromModule(
  require('@expo-google-fonts/instrument-sans/400Regular/InstrumentSans_400Regular.ttf')
).uri;

export type ArticleReaderContentHandle = {
  save(...args: Parameters<DOMImperativeFactory[string]>): void;
};

export type ArticleReaderContentProps = {
  ref?: Ref<ArticleReaderContentHandle>;
  dom?: DOMProps;
  title: string;
  metadata: string;
  blocks: ArticleReadingBlock[];
  preferences: ArticleReaderPreferences;
  colors: {
    canvas: string;
    foreground: string;
    heading: string;
    muted: string;
    secondary: string;
    raised: string;
  };
  bottomPadding: number;
  onSelectionStateChange: (state: ReaderSelectionState) => Promise<void>;
  onReady: () => Promise<void>;
  onSaveSelection: (text: string) => Promise<void>;
  onOpenLink: (url: string) => Promise<void>;
};

function renderInline(
  nodes: ArticleReadingInline[],
  onOpenLink: ArticleReaderContentProps['onOpenLink'],
  linkColor: string
): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === 'text') return node.text;
    const children = renderInline(node.children, onOpenLink, linkColor);
    if (node.type === 'strong') return <strong key={index}>{children}</strong>;
    if (node.type === 'emphasis') return <em key={index}>{children}</em>;
    if (node.type === 'code') return <code key={index}>{children}</code>;
    if (node.type === 'link' && /^https?:\/\//i.test(node.href)) {
      return (
        <a
          key={index}
          href={node.href}
          style={{ color: linkColor }}
          onClick={(event) => {
            event.preventDefault();
            // A selection ending over a link must not navigate away from the reader.
            if (!window.getSelection()?.isCollapsed) return;
            void onOpenLink(node.href);
          }}
        >
          {children}
        </a>
      );
    }
    return <span key={index}>{children}</span>;
  });
}

/** A single browser document gives iOS selection handles across formatted blocks. */
export default function ArticleReaderContent({
  ref,
  title,
  metadata,
  blocks,
  preferences,
  colors,
  bottomPadding,
  onOpenLink,
  onSaveSelection,
  onSelectionStateChange,
  onReady,
}: ArticleReaderContentProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const controller = useRef<ReturnType<typeof createReaderSelection> | null>(null);
  const saveRef = useRef(onSaveSelection);
  const stateRef = useRef(onSelectionStateChange);
  useEffect(() => {
    saveRef.current = onSaveSelection;
  }, [onSaveSelection]);
  useEffect(() => {
    stateRef.current = onSelectionStateChange;
  }, [onSelectionStateChange]);
  useEffect(() => {
    const htmlBackground = document.documentElement.style.backgroundColor;
    const bodyBackground = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = colors.canvas;
    document.body.style.backgroundColor = colors.canvas;
    return () => {
      document.documentElement.style.backgroundColor = htmlBackground;
      document.body.style.backgroundColor = bodyBackground;
    };
  }, [colors.canvas]);
  useEffect(() => {
    // Reveal the WebView only after the themed document has had a frame to paint.
    let secondFrame: number | undefined;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        void onReady().catch(() => undefined);
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      if (secondFrame !== undefined) cancelAnimationFrame(secondFrame);
    };
  }, [onReady]);
  useDOMImperativeHandle<ArticleReaderContentHandle>(
    ref ?? null,
    () => ({
      save() {
        void controller.current?.save();
      },
    }),
    []
  );
  useEffect(() => {
    if (!contentRef.current) return;
    const current = createReaderSelection(
      contentRef.current,
      (state) => {
        void stateRef.current(state).catch(() => undefined);
      },
      (text) => saveRef.current(text)
    );
    controller.current = current;
    return () => {
      current.dispose();
      controller.current = null;
    };
  }, []);
  const { fontSize, lineHeight, fontFamily } = preferences;
  const headingLineHeight = lineHeight === 'compact' ? 1.25 : lineHeight === 'wide' ? 1.45 : 1.35;

  return (
    <article
      className="article-reader-content"
      style={{
        backgroundColor: colors.canvas,
        color: colors.foreground,
        fontFamily: fontFamily === 'sans' ? 'ReaderSans, sans-serif' : 'Georgia, serif',
        fontSize,
        lineHeight: lineHeight === 'compact' ? 1.6 : lineHeight === 'wide' ? 1.9 : 1.75,
        paddingBottom: bottomPadding,
      }}
    >
      <style>{`@font-face { font-family: ReaderSans; src: url(${JSON.stringify(sansFont)}); }`}</style>
      <div ref={contentRef}>
        <header>
          <h1
            style={{
              color: colors.heading,
              fontSize: Math.round(38 * (fontSize / 20)),
              lineHeight: headingLineHeight,
            }}
          >
            {title}
          </h1>
          <p className="article-reader-metadata" style={{ color: colors.muted }}>
            {metadata}
          </p>
        </header>
        {blocks.map((block, index) => {
          const children = renderInline(block.children, onOpenLink, colors.secondary);
          if (block.type === 'image') {
            return block.src && /^https?:\/\//i.test(block.src) ? (
              <figure key={index}>
                <img src={block.src} alt={block.alt ?? ''} />
              </figure>
            ) : null;
          }
          if (block.type === 'heading') {
            const level = block.level ?? 2;
            const Heading = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4';
            return (
              <Heading
                key={index}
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
              <blockquote key={index} style={{ borderColor: colors.secondary }}>
                {children}
              </blockquote>
            );
          }
          if (block.type === 'code') {
            return (
              <pre
                key={index}
                style={{ backgroundColor: colors.raised, fontSize: Math.max(13, fontSize - 5) }}
              >
                {children}
              </pre>
            );
          }
          return (
            <p key={index}>
              {block.type === 'listItem' ? `${block.ordered ? `${index + 1}.` : '•'} ` : null}
              {children}
            </p>
          );
        })}
      </div>
    </article>
  );
}
