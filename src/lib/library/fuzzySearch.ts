import { getItemSearchFields } from './searchFields';
import type { LibraryItem } from './types';

/**
 * Typo-tolerant search over the cards already in memory.
 *
 * The SQLite index only does `LIKE '%query%'`, which misses typos and, because
 * SQLite's LOWER() is ASCII-only, accents too ("acao" never finds "Ação").
 * This module complements it: every searchable word of the library goes into a
 * vocabulary (word -> cards), each query word is compared against that
 * vocabulary once with a bounded edit distance, and a card matches when every
 * query word matched one of its words.
 */

/** Pause in typing before typo-tolerant matches join the exact ones. */
export const APPROXIMATE_SEARCH_DELAY_MS = 150;

type FuzzyIndex = {
  items: LibraryItem[];
  /** Distinct normalized words of the library. */
  words: string[];
  /** Letter signature of each word (see `letterMask`), aligned with `words`. */
  masks: Uint32Array;
  /** Indexes (into `items`) of the cards containing each word, aligned with `words`. */
  cards: number[][];
  /** Query word -> best typos per card, reused while the user keeps typing. */
  wordMatches: Map<string, Map<number, number>>;
};

export type FuzzyMatch = {
  item: LibraryItem;
  /** Total typos needed to match; 0 means it only differed by accents/case. */
  typos: number;
};

let rowBuffer = new Int32Array(64);
const COMBINING_MARKS = /[̀-ͯ]/g;
const WORD_SEPARATORS = /[^0-9a-zÀ-￿]+/;
const MIN_WORD_LENGTH = 2;

/** Lowercases and strips accents so "Ação" and "acao" compare equal. */
export function normalizeSearchText(value: string): string {
  let text = value.toLowerCase();
  try {
    text = text.normalize('NFD').replace(COMBINING_MARKS, '');
  } catch {
    // normalize() unavailable: keep the lowercased text.
  }
  return text;
}

export function tokenizeSearchText(value: string): string[] {
  return normalizeSearchText(value)
    .split(WORD_SEPARATORS)
    .filter((word) => word.length > 0);
}

/**
 * One bit per letter/digit present in the word. A word within `n` edits of
 * the query can lack at most `n` of the query's distinct letters, so comparing
 * masks rules out most of the vocabulary before the edit distance runs.
 */
export function letterMask(word: string): number {
  let mask = 0;
  for (let i = 0; i < word.length; i += 1) {
    const code = word.charCodeAt(i);
    let bit: number;
    if (code >= 97 && code <= 122) bit = code - 97;
    else if (code >= 48 && code <= 57) bit = 26 + ((code - 48) % 5);
    else bit = 31;
    mask |= 1 << bit;
  }
  return mask >>> 0;
}

function countBits(value: number): number {
  let count = 0;
  let rest = value >>> 0;
  while (rest) {
    rest &= rest - 1;
    count += 1;
  }
  return count;
}

/** Typos tolerated for a query word: none for short words, then 1, then 2. */
export function allowedTypos(wordLength: number): number {
  if (wordLength < 4) return 0;
  if (wordLength < 8) return 1;
  return 2;
}

/**
 * Optimal string alignment distance (Levenshtein + adjacent transpositions),
 * giving up early once it is certain to exceed `max`.
 */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a === b) return 0;
  const width = b.length + 1;
  if (rowBuffer.length < width * 3) rowBuffer = new Int32Array(width * 3);
  // Three rolling rows (i-2, i-1, i) in one reused buffer: no allocation per call.
  let prevPrev = 0;
  let prev = width;
  let current = width * 2;
  for (let j = 0; j < width; j += 1) rowBuffer[prev + j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    rowBuffer[current] = i;
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      let value = Math.min(
        rowBuffer[prev + j] + 1,
        rowBuffer[current + j - 1] + 1,
        rowBuffer[prev + j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a.charCodeAt(i - 1) === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === b.charCodeAt(j - 1)
      ) {
        value = Math.min(value, rowBuffer[prevPrev + j - 2] + 1);
      }
      rowBuffer[current + j] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return max + 1;
    const recycled = prevPrev;
    prevPrev = prev;
    prev = current;
    current = recycled;
  }
  return rowBuffer[prev + b.length];
}

/**
 * Typos needed for `queryWord` to match `word`, or null when it doesn't.
 * A word matches when it contains the query word, or is within the allowed
 * edit distance of it, either whole or as a prefix (so a misspelled word that
 * is still being typed, like "progrma", already finds "programming").
 */
export function matchWord(queryWord: string, word: string): number | null {
  if (word.includes(queryWord)) return 0;
  const max = allowedTypos(queryWord.length);
  if (max === 0) return null;
  let best = editDistance(queryWord, word, max);
  for (let length = queryWord.length - 1; length <= queryWord.length + 1; length += 1) {
    if (best === 0) break;
    if (length < MIN_WORD_LENGTH || length >= word.length) continue;
    best = Math.min(best, editDistance(queryWord, word.slice(0, length), max));
  }
  return best <= max ? best : null;
}

function buildIndex(items: LibraryItem[]): FuzzyIndex {
  const cardsByWord = new Map<string, number[]>();
  items.forEach((item, index) => {
    const { title, text, note, url, tags } = getItemSearchFields(item);
    const seen = new Set<string>();
    for (const field of [title, text, note, url, ...tags]) {
      if (!field) continue;
      for (const word of tokenizeSearchText(field)) {
        if (word.length >= MIN_WORD_LENGTH) seen.add(word);
      }
    }
    for (const word of seen) {
      const cards = cardsByWord.get(word);
      if (cards) cards.push(index);
      else cardsByWord.set(word, [index]);
    }
  });
  const words = [...cardsByWord.keys()];
  const masks = new Uint32Array(words.length);
  words.forEach((word, i) => {
    masks[i] = letterMask(word);
  });
  return {
    items,
    words,
    masks,
    cards: words.map((word) => cardsByWord.get(word) ?? []),
    wordMatches: new Map(),
  };
}

const indexCache = new WeakMap<LibraryItem[], FuzzyIndex>();

/** Built lazily on the first search and reused until the item list changes. */
function getIndex(items: LibraryItem[]): FuzzyIndex {
  let index = indexCache.get(items);
  if (!index) {
    index = buildIndex(items);
    indexCache.set(items, index);
  }
  return index;
}

const MAX_CACHED_WORDS = 50;

function matchVocabulary(index: FuzzyIndex, queryWord: string): Map<number, number> {
  const cached = index.wordMatches.get(queryWord);
  if (cached) return cached;
  const best = new Map<number, number>();
  const max = allowedTypos(queryWord.length);
  const queryMask = letterMask(queryWord);
  const { words, masks, cards } = index;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    let typos: number | null;
    if (word.includes(queryWord)) typos = 0;
    // Cheap rejections before the edit distance: too short, or too many
    // of the query's letters missing from the word.
    else if (max === 0 || word.length < queryWord.length - max) continue;
    else if (countBits(queryMask & ~masks[i]) > max) continue;
    else typos = matchWord(queryWord, word);
    if (typos === null) continue;
    for (const card of cards[i]) {
      const current = best.get(card);
      if (current === undefined || typos < current) best.set(card, typos);
    }
  }
  if (index.wordMatches.size >= MAX_CACHED_WORDS) index.wordMatches.clear();
  index.wordMatches.set(queryWord, best);
  return best;
}

/**
 * Cards whose words match every word of `query`, allowing a few typos and
 * ignoring accents and case. Sorted by fewest typos, then newest first.
 */
export function fuzzySearchItems(items: LibraryItem[], query: string): FuzzyMatch[] {
  const queryWords = [...new Set(tokenizeSearchText(query))];
  if (queryWords.length === 0 || items.length === 0) return [];
  const index = getIndex(items);

  let totals: Map<number, number> | null = null;
  for (const queryWord of queryWords) {
    const matches = matchVocabulary(index, queryWord);
    const next = new Map<number, number>();
    for (const [card, typos] of matches) {
      if (!totals) next.set(card, typos);
      else if (totals.has(card)) next.set(card, typos + (totals.get(card) ?? 0));
    }
    totals = next;
    if (totals.size === 0) return [];
  }

  return [...(totals ?? [])]
    .map(([card, typos]) => ({ item: items[card], typos }))
    .sort(
      (a, b) => a.typos - b.typos || (b.item.createdAt ?? '').localeCompare(a.item.createdAt ?? '')
    );
}
