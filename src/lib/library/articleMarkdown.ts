import type { ArticleReadingBlock, ArticleReadingInline } from './types';

function escapeText(text: string): string {
  return text.replace(/[\\`*_{}\[\]()#+.!>|~-]/g, '\\$&');
}

function inlineText(nodes: ArticleReadingInline[]): string {
  return nodes
    .map((node) => (node.type === 'text' ? node.text : inlineText(node.children)))
    .join('');
}

function serializeInline(nodes: ArticleReadingInline[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeText(node.text);
        case 'strong':
          return `**${serializeInline(node.children)}**`;
        case 'emphasis':
          return `*${serializeInline(node.children)}*`;
        case 'code':
          return `\`${inlineText(node.children).replace(/`/g, '\\`')}\``;
        case 'link':
          if (!inlineText(node.children).trim()) return '';
          return `[${serializeInline(node.children)}](${node.href.replace(/[ ()]/g, (char) => encodeURIComponent(char))})`;
      }
    })
    .join('');
}

/** Serializes the supported Reading Mode formatting as portable Markdown. */
export function serializeArticleMarkdown(blocks: ArticleReadingBlock[]): string {
  let orderedIndex = 0;
  return blocks
    .map((block) => {
      const content = serializeInline(block.children);
      switch (block.type) {
        case 'image':
          orderedIndex = 0;
          if (!block.src) return '';
          return `![${escapeText(block.alt ?? '')}](${block.src.replace(/[ ()]/g, (char) => encodeURIComponent(char))})`;
        case 'heading':
          orderedIndex = 0;
          return `${'#'.repeat(block.level ?? 2)} ${content}`;
        case 'listItem':
          orderedIndex = block.ordered ? orderedIndex + 1 : 0;
          return `${block.ordered ? `${orderedIndex}.` : '-'} ${content}`;
        case 'blockquote':
          orderedIndex = 0;
          return `> ${content}`;
        case 'code':
          orderedIndex = 0;
          return `\`\`\`\n${inlineText(block.children)}\n\`\`\``;
        default:
          orderedIndex = 0;
          return content;
      }
    })
    .join('\n\n');
}

function parseInline(markdown: string): ArticleReadingInline[] {
  const nodes: ArticleReadingInline[] = [];
  const pattern = /\*\*([\s\S]+?)\*\*|\*([^*]+?)\*|`([^`]+)`|\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const unescape = (text: string) => text.replace(/\\([\\`*_{}\[\]()#+.!>|~-])/g, '$1');
  while ((match = pattern.exec(markdown))) {
    if (match.index > lastIndex) {
      nodes.push({ type: 'text', text: unescape(markdown.slice(lastIndex, match.index)) });
    }
    if (match[1] !== undefined) {
      nodes.push({ type: 'strong', children: parseInline(match[1]) });
    } else if (match[2] !== undefined) {
      nodes.push({ type: 'emphasis', children: parseInline(match[2]) });
    } else if (match[3] !== undefined) {
      nodes.push({ type: 'code', children: [{ type: 'text', text: match[3] }] });
    } else if (match[4] && match[5] !== undefined) {
      nodes.push({
        type: 'link',
        href: match[5].replace(/%20/g, ' '),
        children: parseInline(match[4]),
      });
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < markdown.length)
    nodes.push({ type: 'text', text: unescape(markdown.slice(lastIndex)) });
  return nodes;
}

/** Parses the Markdown subset written by `serializeArticleMarkdown`. */
export function parseArticleMarkdown(markdown: string): ArticleReadingBlock[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: ArticleReadingBlock[] = [];
  let paragraph: string[] = [];
  let code: string[] | null = null;
  const flushParagraph = () => {
    const text = paragraph.join(' ').trim();
    if (text) blocks.push({ type: 'paragraph', children: parseInline(text) });
    paragraph = [];
  };
  for (const line of lines) {
    if (code) {
      if (line.startsWith('```')) {
        blocks.push({ type: 'code', children: [{ type: 'text', text: code.join('\n') }] });
        code = null;
      } else code.push(line);
      continue;
    }
    if (line.startsWith('```')) {
      flushParagraph();
      code = [];
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3 | 4,
        children: parseInline(heading[2]),
      });
      continue;
    }
    const image = /^!\[([\s\S]*?)\]\((https?:\/\/[^)\s]+)\)$/.exec(line);
    if (image) {
      flushParagraph();
      blocks.push({
        type: 'image',
        src: image[2].replace(/%20/g, ' '),
        alt: image[1].replace(/\\([\\`*_{}\[\]()#+.!>|~-])/g, '$1'),
        children: [],
      });
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph();
      blocks.push({ type: 'blockquote', children: parseInline(quote[1]) });
      continue;
    }
    const listItem = /^(\d+\.|-|\*)\s+(.*)$/.exec(line);
    if (listItem) {
      flushParagraph();
      blocks.push({
        type: 'listItem',
        ordered: /^\d/.test(listItem[1]),
        children: parseInline(listItem[2]),
      });
      continue;
    }
    paragraph.push(line);
  }
  if (code) blocks.push({ type: 'code', children: [{ type: 'text', text: code.join('\n') }] });
  flushParagraph();
  return blocks;
}
