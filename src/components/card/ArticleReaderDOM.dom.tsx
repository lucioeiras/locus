'use dom';

import { useEffect } from 'react';
import { Readability } from '@mozilla/readability';
import type { ArticleReadingBlock, ArticleReadingInline } from '@/lib/library/types';
import type { DOMProps } from 'expo/dom';

export type ArticleReaderExtraction = {
  blocks: ArticleReadingBlock[];
  author?: string;
  publishedAt?: string;
};

type Props = {
  dom?: DOMProps;
  html: string;
  url: string;
  onExtracted: (extraction: ArticleReaderExtraction) => Promise<void>;
  onError: () => Promise<void>;
};

function bestSrcsetCandidate(value: string | null): string | undefined {
  if (!value) return undefined;
  const candidates = value
    .split(',')
    .map((entry) => entry.trim().split(/\s+/))
    .filter(([src]) => /^https?:|^\//i.test(src ?? ''))
    .map(([src, size]) => ({ src, size: Number.parseFloat(size ?? '') || 1 }))
    .sort((a, b) => b.size - a.size);
  return candidates[0]?.src;
}

function getImageSource(image: HTMLImageElement, baseUrl: string): string | undefined {
  const picture = image.closest('picture');
  const candidates = [
    image.getAttribute('data-src'),
    image.getAttribute('data-lazy-src'),
    image.getAttribute('data-original'),
    image.getAttribute('data-original-src'),
    image.getAttribute('data-image'),
    bestSrcsetCandidate(image.getAttribute('data-srcset')),
    bestSrcsetCandidate(image.getAttribute('srcset')),
    ...Array.from(picture?.querySelectorAll('source[srcset], source[data-srcset]') ?? []).map(
      (source) =>
        bestSrcsetCandidate(source.getAttribute('data-srcset')) ??
        bestSrcsetCandidate(source.getAttribute('srcset'))
    ),
    image.getAttribute('src'),
    image.currentSrc,
  ];
  for (const candidate of candidates) {
    if (!candidate || candidate.startsWith('data:') || candidate.startsWith('blob:')) continue;
    try {
      const resolved = new URL(candidate, baseUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') return resolved.href;
    } catch {
      // Try another source attribute.
    }
  }
  return undefined;
}

function isAuthorImage(image: HTMLImageElement, byline: string): boolean {
  const clues = [
    image.alt,
    image.id,
    image.className,
    image.getAttribute('data-testid'),
    image.parentElement?.className,
    image.parentElement?.id,
  ]
    .filter(Boolean)
    .join(' ');
  if (/avatar|author|profile|headshot|byline|user[-_ ]?(photo|image)/i.test(clues)) return true;
  const cleanAlt = image.alt.trim().toLowerCase();
  const cleanByline = byline.trim().toLowerCase();
  if (cleanAlt.length > 2 && cleanByline && cleanAlt === cleanByline) return true;
  const width = image.naturalWidth || Number(image.getAttribute('width')) || 0;
  const height = image.naturalHeight || Number(image.getAttribute('height')) || 0;
  return width > 0 && height > 0 && width <= 80 && height <= 80;
}

function readInline(node: Node): ArticleReadingInline[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? '';
    return text ? [{ type: 'text', text }] : [];
  }
  if (!(node instanceof HTMLElement)) return [];
  const tag = node.tagName.toLowerCase();
  const children = Array.from(node.childNodes).flatMap(readInline);
  if (tag === 'strong' || tag === 'b') return [{ type: 'strong', children }];
  if (tag === 'em' || tag === 'i') return [{ type: 'emphasis', children }];
  if (tag === 'code' || tag === 'kbd' || tag === 'samp') return [{ type: 'code', children }];
  const href = tag === 'a' ? (node as HTMLAnchorElement).href : '';
  if (href && children.length > 0 && /^https?:\/\//i.test(href)) {
    return [{ type: 'link', href, children }];
  }
  return children;
}

function inlineText(nodes: ArticleReadingInline[]): string {
  return nodes
    .map((node) => (node.type === 'text' ? node.text : inlineText(node.children)))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Runs Readability where a real DOM is available on native and web. */
export default function ArticleReaderDOM({ html, url, onExtracted, onError }: Props) {
  useEffect(() => {
    try {
      const document = new DOMParser().parseFromString(html, 'text/html');
      const base = document.createElement('base');
      base.href = url;
      document.head.prepend(base);
      const sourceDocument = document.cloneNode(true) as Document;
      const article = new Readability(document).parse();
      if (!article) throw new Error('No readable article found');

      const content = new DOMParser().parseFromString(article.content ?? '', 'text/html');
      const contentBase = content.createElement('base');
      contentBase.href = url;
      content.head.prepend(contentBase);
      const nodes = Array.from(
        content.body.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, pre, figure, img')
      ).filter((node) => {
        const tag = node.tagName.toLowerCase();
        if (tag === 'img' && node.parentElement?.closest('figure')) return false;
        if (tag === 'img') return true;
        return !node.parentElement?.closest('li, blockquote, pre, figure');
      });
      const result: ArticleReadingBlock[] = nodes.flatMap<ArticleReadingBlock>((node) => {
        const tag = node.tagName.toLowerCase();
        if (tag === 'figure' || tag === 'img') {
          const image = tag === 'img' ? (node as HTMLImageElement) : node.querySelector('img');
          if (!image || isAuthorImage(image, article.byline ?? '')) return [];
          const src = getImageSource(image, url);
          if (!src) return [];
          return [
            {
              type: 'image',
              src,
              alt: image?.alt?.trim() ?? '',
              children: [],
            },
          ];
        }
        const children = Array.from(node.childNodes).flatMap(readInline);
        if (!children.length || !inlineText(children)) return [];
        if (/^h[1-4]$/.test(tag)) {
          return [{ type: 'heading', level: Number(tag[1]) as 1 | 2 | 3 | 4, children }];
        }
        if (tag === 'li') {
          return [
            {
              type: 'listItem',
              ordered: node.parentElement?.tagName.toLowerCase() === 'ol',
              children,
            },
          ];
        }
        if (tag === 'blockquote') return [{ type: 'blockquote', children }];
        if (tag === 'pre') return [{ type: 'code', children }];
        return [{ type: 'paragraph', children }];
      });
      const fallback = (article.textContent ?? '').trim();
      if (result.length === 0 && fallback) {
        result.push({ type: 'paragraph', children: [{ type: 'text', text: fallback }] });
      }
      if (!result.length) throw new Error('No readable article content found');

      const articleRoot =
        sourceDocument.querySelector('[itemprop="articleBody"]') ??
        sourceDocument.querySelector(
          '.article-body, .article-content, .post-content, .entry-content, .story-body'
        ) ??
        sourceDocument.querySelector('article') ??
        sourceDocument.querySelector('main');
      const includedImages = new Set(
        result.filter((block) => block.type === 'image').map((block) => block.src)
      );
      if (articleRoot) {
        const sourceNodes = Array.from(
          articleRoot.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, pre, figure, img')
        ).filter((node) => {
          const tag = node.tagName.toLowerCase();
          if (tag === 'img' && node.parentElement?.closest('figure')) return false;
          if (tag === 'img') return true;
          return !node.parentElement?.closest('li, blockquote, pre, figure');
        });
        const supplemental = new Map<number, ArticleReadingBlock[]>();
        for (const [sourceIndex, node] of sourceNodes.entries()) {
          const tag = node.tagName.toLowerCase();
          if (tag !== 'img' && tag !== 'figure') continue;
          const image = tag === 'img' ? (node as HTMLImageElement) : node.querySelector('img');
          if (!image || isAuthorImage(image, article.byline ?? '')) continue;
          const src = getImageSource(image, url);
          if (!src || includedImages.has(src)) continue;
          includedImages.add(src);
          const block: ArticleReadingBlock = {
            type: 'image',
            src,
            alt: image.alt.trim(),
            children: [],
          };

          let beforeIndex: number | undefined;
          for (
            let previous = sourceIndex - 1;
            previous >= 0 && beforeIndex === undefined;
            previous--
          ) {
            const previousNode = sourceNodes[previous];
            const previousTag = previousNode.tagName.toLowerCase();
            if (previousTag === 'img' || previousTag === 'figure') continue;
            const anchorText = inlineText(Array.from(previousNode.childNodes).flatMap(readInline));
            if (anchorText.length < 24) continue;
            const matchIndex = result.findIndex((candidate) => {
              if (candidate.type === 'image') return false;
              const candidateText = inlineText(candidate.children);
              if (candidateText.length < 24) return false;
              const prefix = anchorText.slice(0, Math.min(anchorText.length, 80));
              const candidatePrefix = candidateText.slice(0, Math.min(candidateText.length, 80));
              return candidateText.includes(prefix) || anchorText.includes(candidatePrefix);
            });
            if (matchIndex >= 0) beforeIndex = matchIndex + 1;
          }

          if (beforeIndex === undefined) {
            for (let next = sourceIndex + 1; next < sourceNodes.length; next++) {
              const nextNode = sourceNodes[next];
              const nextTag = nextNode.tagName.toLowerCase();
              if (nextTag === 'img' || nextTag === 'figure') continue;
              const anchorText = inlineText(Array.from(nextNode.childNodes).flatMap(readInline));
              if (anchorText.length < 24) continue;
              const matchIndex = result.findIndex((candidate) => {
                if (candidate.type === 'image') return false;
                const candidateText = inlineText(candidate.children);
                if (candidateText.length < 24) return false;
                const prefix = anchorText.slice(0, Math.min(anchorText.length, 80));
                const candidatePrefix = candidateText.slice(0, Math.min(candidateText.length, 80));
                return candidateText.includes(prefix) || anchorText.includes(candidatePrefix);
              });
              if (matchIndex >= 0) {
                beforeIndex = matchIndex;
                break;
              }
            }
          }
          const position = Math.min(beforeIndex ?? result.length, result.length);
          supplemental.set(position, [...(supplemental.get(position) ?? []), block]);
        }
        if (supplemental.size) {
          const merged: ArticleReadingBlock[] = [];
          for (let index = 0; index <= result.length; index++) {
            merged.push(...(supplemental.get(index) ?? []));
            if (index < result.length) merged.push(result[index]);
          }
          result.splice(0, result.length, ...merged);
        }
      }
      void onExtracted({
        blocks: result,
        ...(article.byline?.trim() ? { author: article.byline.trim() } : {}),
        ...(article.publishedTime?.trim() ? { publishedAt: article.publishedTime.trim() } : {}),
      });
    } catch {
      void onError();
    }
  }, [html, onError, onExtracted, url]);

  return null;
}
