import {
  allowedTypos,
  editDistance,
  fuzzySearchItems,
  letterMask,
  matchWord,
  normalizeSearchText,
  tokenizeSearchText,
} from '@/lib/library/fuzzySearch';
import type { LibraryItem } from '@/lib/library/types';

const note = (id: string, text: string, extra: Partial<LibraryItem> = {}): LibraryItem =>
  ({
    id,
    version: 1,
    type: 'note',
    text,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...extra,
  }) as LibraryItem;

const ids = (items: LibraryItem[], query: string) =>
  fuzzySearchItems(items, query).map((match) => match.item.id);

describe('normalizeSearchText / tokenizeSearchText', () => {
  it('lowercases and strips accents', () => {
    expect(normalizeSearchText('Ação ÉPICA São Paulo')).toBe('acao epica sao paulo');
  });

  it('splits on punctuation and whitespace', () => {
    expect(tokenizeSearchText('Café, pão & https://www.Exemplo.com/receita')).toEqual([
      'cafe',
      'pao',
      'https',
      'www',
      'exemplo',
      'com',
      'receita',
    ]);
  });

  it('returns no words for blank input', () => {
    expect(tokenizeSearchText('  ,. ')).toEqual([]);
  });
});

describe('letterMask', () => {
  it('sets one bit per distinct letter', () => {
    expect(letterMask('abc')).toBe(0b111);
    expect(letterMask('aaa')).toBe(letterMask('a'));
    expect(letterMask('ba')).toBe(letterMask('ab'));
  });

  it('never rules out a word that is within the typo limit', () => {
    const items = [note('x', 'arquitetura'), note('y', 'livros')];
    expect(fuzzySearchItems(items, 'arqitetrua').map((m) => m.item.id)).toEqual(['x']);
    expect(fuzzySearchItems(items, 'lirvo').map((m) => m.item.id)).toEqual(['y']);
  });
});

describe('allowedTypos', () => {
  it('scales with word length', () => {
    expect([1, 3, 4, 7, 8, 15].map(allowedTypos)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('editDistance', () => {
  it('counts substitutions, insertions, deletions and transpositions as one edit', () => {
    expect(editDistance('livro', 'livro', 2)).toBe(0);
    expect(editDistance('livro', 'lirvo', 2)).toBe(1);
    expect(editDistance('livro', 'livor', 2)).toBe(1);
    expect(editDistance('livro', 'livo', 2)).toBe(1);
    expect(editDistance('livro', 'livros', 2)).toBe(1);
    expect(editDistance('livro', 'lavra', 2)).toBe(2);
  });

  it('stops early once the distance is beyond the limit', () => {
    expect(editDistance('abc', 'xyz', 1)).toBe(2);
    expect(editDistance('a', 'abcdef', 2)).toBe(3);
  });
});

describe('matchWord', () => {
  it('matches substrings without typos', () => {
    expect(matchWord('gram', 'programming')).toBe(0);
  });

  it('tolerates typos in whole words and in prefixes still being typed', () => {
    expect(matchWord('pyhton', 'python')).toBe(1);
    expect(matchWord('progrma', 'programming')).toBe(1);
    expect(matchWord('arquitetrua', 'arquitetura')).toBe(1);
  });

  it('requires exact substrings for short words', () => {
    expect(matchWord('cao', 'cat')).toBeNull();
    expect(matchWord('ca', 'cat')).toBe(0);
  });

  it('rejects words that are too different', () => {
    expect(matchWord('python', 'pascal')).toBeNull();
    expect(matchWord('livro', 'filme')).toBeNull();
  });
});

describe('fuzzySearchItems', () => {
  const items = [
    {
      id: 'dune',
      version: 1,
      type: 'book',
      isbn: '9788576573135',
      title: 'Duna',
      authors: ['Frank Herbert'],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    } as LibraryItem,
    note('acao', 'Filmes de ação para o fim de semana'),
    note('py', 'Notas de Python', { tags: ['desenvolvimento'] }),
    note('js', 'Notas de JavaScript', { createdAt: '2026-12-05T00:00:00.000Z' }),
  ];

  it('finds cards despite typos and missing accents', () => {
    expect(ids(items, 'frank hebert')).toEqual(['dune']);
    expect(ids(items, 'acao')).toEqual(['acao']);
    expect(ids(items, 'pyhton')).toEqual(['py']);
  });

  it('searches tags', () => {
    expect(ids(items, 'desenvolvimeto')).toEqual(['py']);
  });

  it('requires every query word to match', () => {
    expect(ids(items, 'notas pyhton')).toEqual(['py']);
    expect(ids(items, 'notas cobol')).toEqual([]);
  });

  it('ranks fewer typos first, then newest', () => {
    expect(ids(items, 'notas')).toEqual(['js', 'py']);
    const ranked = [note('typo', 'Pythn'), note('exact', 'Python')];
    expect(ids(ranked, 'python')).toEqual(['exact', 'typo']);
  });

  it('returns nothing for empty queries or libraries', () => {
    expect(ids(items, '   ')).toEqual([]);
    expect(ids([], 'python')).toEqual([]);
  });

  it('rebuilds the index when the item list changes', () => {
    expect(ids(items, 'rust')).toEqual([]);
    expect(ids([...items, note('rs', 'Rust')], 'rust')).toEqual(['rs']);
  });
});
