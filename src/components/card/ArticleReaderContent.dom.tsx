'use dom';

import { useEffect, useRef, type Ref } from 'react';
import { useDOMImperativeHandle, type DOMProps, type DOMImperativeFactory } from 'expo/dom';
import { Asset } from 'expo-asset';
import type { ArticleReadingBlock } from '@/lib/library/types';
import {
  isHighlightColor,
  readerPlainText,
  type ArticleHighlight,
  type HighlightColor,
} from '@/lib/articleHighlights';
import { offsetsFromRange, selectHighlightAt } from '@/lib/articleHighlightDom';
import { readerTopPadding } from '@/lib/articleReaderLayout';
import { ArticleReaderBlocks } from './ArticleReaderBlocks';
import type { ArticleReaderPreferences } from '@/lib/articleReaderPreferences';
import type { ThemeColors } from '@/lib/theme';
import './ArticleReaderContent.css';
import { createReaderSelection, type ReaderSelectionState } from '@/lib/articleReaderSelection';

const sansFont = Asset.fromModule(
  require('@expo-google-fonts/instrument-sans/400Regular/InstrumentSans_400Regular.ttf')
).uri;

export type ArticleReaderContentHandle = {
  save(...args: Parameters<DOMImperativeFactory[string]>): void;
  /** Paints the current selection; the color is the first argument. */
  highlight(...args: Parameters<DOMImperativeFactory[string]>): void;
};

export type NewArticleHighlight = Pick<ArticleHighlight, 'start' | 'end' | 'text' | 'color'>;

export type ArticleReaderContentProps = {
  ref?: Ref<ArticleReaderContentHandle>;
  dom?: DOMProps;
  title: string;
  metadata: string;
  blocks: ArticleReadingBlock[];
  /** Already re-anchored to `blocks`. */
  highlights: ArticleHighlight[];
  isDark: boolean;
  preferences: ArticleReaderPreferences;
  colors: ThemeColors;
  /** Safe-area inset: the reader fills the screen, so text starts below the status bar. */
  topPadding: number;
  bottomPadding: number;
  onSelectionStateChange: (state: ReaderSelectionState) => Promise<void>;
  onReady: () => Promise<void>;
  onSaveSelection: (text: string) => Promise<void>;
  onCreateHighlight: (highlight: NewArticleHighlight) => Promise<void>;
  onOpenLink: (url: string) => Promise<void>;
};

/** A single browser document gives iOS selection handles across formatted blocks. */
export default function ArticleReaderContent({
  ref,
  title,
  metadata,
  blocks,
  highlights,
  isDark,
  preferences,
  colors,
  topPadding,
  bottomPadding,
  onOpenLink,
  onSaveSelection,
  onCreateHighlight,
  onSelectionStateChange,
  onReady,
}: ArticleReaderContentProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const controller = useRef<ReturnType<typeof createReaderSelection> | null>(null);
  const saveRef = useRef(onSaveSelection);
  const stateRef = useRef(onSelectionStateChange);
  const createHighlightRef = useRef(onCreateHighlight);
  const highlightsRef = useRef(highlights);
  const blocksRef = useRef(blocks);
  useEffect(() => {
    createHighlightRef.current = onCreateHighlight;
    highlightsRef.current = highlights;
    blocksRef.current = blocks;
  }, [blocks, highlights, onCreateHighlight]);
  useEffect(() => {
    saveRef.current = onSaveSelection;
  }, [onSaveSelection]);
  useEffect(() => {
    stateRef.current = onSelectionStateChange;
  }, [onSelectionStateChange]);
  useEffect(() => {
    const htmlBackground = document.documentElement.style.backgroundColor;
    const bodyBackground = document.body.style.backgroundColor;
    document.documentElement.style.backgroundColor = colors.gray2;
    document.body.style.backgroundColor = colors.gray2;
    return () => {
      document.documentElement.style.backgroundColor = htmlBackground;
      document.body.style.backgroundColor = bodyBackground;
    };
  }, [colors.gray2]);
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
      highlight(color) {
        const root = contentRef.current;
        const selection = document.getSelection();
        if (!root || !isHighlightColor(color) || !selection?.rangeCount) return;
        const offsets = offsetsFromRange(root, selection.getRangeAt(0));
        if (!offsets) return;
        const text = readerPlainText(blocksRef.current).slice(offsets.start, offsets.end);
        if (!text.trim()) return;
        selection.removeAllRanges();
        void createHighlightRef
          .current({ ...offsets, text, color: color as HighlightColor })
          .catch(() => undefined);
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
      (text) => saveRef.current(text),
      (range) => {
        const offsets = contentRef.current && offsetsFromRange(contentRef.current, range);
        if (!offsets) return null;
        return (
          highlightsRef.current.find(
            (entry) => entry.start === offsets.start && entry.end === offsets.end
          )?.id ?? null
        );
      }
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
        backgroundColor: colors.gray2,
        color: colors.gray13,
        fontFamily: fontFamily === 'sans' ? 'ReaderSans, sans-serif' : 'Georgia, serif',
        fontSize,
        lineHeight: lineHeight === 'compact' ? 1.6 : lineHeight === 'wide' ? 1.9 : 1.75,
        paddingTop: readerTopPadding(topPadding),
        paddingBottom: bottomPadding,
      }}
    >
      <style>{`@font-face { font-family: ReaderSans; src: url(${JSON.stringify(sansFont)}); }`}</style>
      <div
        ref={contentRef}
        onClick={(event) => {
          if (contentRef.current) {
            selectHighlightAt(contentRef.current, event.target as Node, highlightsRef.current);
          }
        }}
      >
        <header>
          <h1
            style={{
              color: colors.gray11,
              fontSize: Math.round(38 * (fontSize / 20)),
              lineHeight: headingLineHeight,
            }}
          >
            {title}
          </h1>
          <p className="article-reader-metadata" style={{ color: colors.gray7 }}>
            {metadata}
          </p>
        </header>
        <ArticleReaderBlocks
          blocks={blocks}
          highlights={highlights}
          isDark={isDark}
          linkColor={colors.gray9}
          quoteBorder={colors.gray9}
          codeBackground={colors.gray4}
          fontSize={fontSize}
          headingLineHeight={headingLineHeight}
          onOpenLink={onOpenLink}
        />
      </div>
    </article>
  );
}
