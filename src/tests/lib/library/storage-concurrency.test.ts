import {
  setRelatedItemsInLibrary,
  addTextItemToLibrary,
  updateItemInLibrary,
  updateItemsInLibrary,
} from '@/lib/library/storage';
import { clearSourceCache, upsertCachedItems } from '@/lib/library/cache';

const mockFiles = new Map<string, string>();
let mockReadGate: Promise<void> | undefined;
let mockWriteFailure: ((name: string, text: string) => boolean) | undefined;

jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('@/lib/library/metadata', () => ({}));
jest.mock('@/lib/library/cache', () => ({
  upsertCachedItems: jest.fn(),
  clearSourceCache: jest.fn(),
}));
jest.mock('expo-file-system', () => {
  class File {
    name: string;
    lastModified = 100;
    constructor(...parts: unknown[]) {
      this.name = String(parts[parts.length - 1]);
    }
    get exists() {
      return mockFiles.has(this.name);
    }
    create() {
      mockFiles.set(this.name, '');
    }
    delete() {
      mockFiles.delete(this.name);
    }
    async text() {
      if (this.name === 'a.json' && mockReadGate) await mockReadGate;
      return mockFiles.get(this.name);
    }
    write(text: string) {
      if (mockWriteFailure?.(this.name, text)) throw new Error('write failed');
      mockFiles.set(this.name, text);
    }
  }
  return {
    File,
    Paths: { document: 'file:///library' },
    Directory: class {
      exists = true;
      uri = 'file:///library';
      list() {
        return [...mockFiles.keys()].map((name) => new File(name));
      }
    },
  };
});

const source = { kind: 'local' as const };
const makeItem = (id: string, relatedItemIds?: string[]) => ({
  id,
  type: 'note',
  text: `Note ${id}`,
  version: 1,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...(relatedItemIds ? { relatedItemIds } : {}),
  tags: ['keep'],
  customField: 'preserve',
});
const put = (id: string, related?: string[]) =>
  mockFiles.set(`${id}.json`, JSON.stringify(makeItem(id, related)));
const read = (id: string) => JSON.parse(mockFiles.get(`${id}.json`)!);

beforeEach(() => {
  mockFiles.clear();
  mockWriteFailure = undefined;
  mockReadGate = undefined;
  jest.clearAllMocks();
  put('a');
  put('b', ['c']);
  put('c', ['b']);
});

it('preserves edits when single, batch and relationship writes overlap', async () => {
  await Promise.all([
    updateItemInLibrary(source, 'a', { title: 'Individual' }),
    updateItemsInLibrary(source, [{ itemId: 'a', updates: { tags: ['batch'] } }]),
    setRelatedItemsInLibrary(source, 'a', ['b']),
  ]);
  expect(read('a')).toMatchObject({ title: 'Individual', tags: ['batch'], relatedItemIds: ['b'] });
  expect(read('b').relatedItemIds).toContain('a');
});

it('rolls back a failed batch before a queued individual edit runs', async () => {
  let failed = false;
  mockWriteFailure = (name, text) => {
    if (!failed && name === 'b.json' && text.includes('Batch')) {
      failed = true;
      return true;
    }
    return false;
  };
  const batch = updateItemsInLibrary(source, [
    { itemId: 'a', updates: { title: 'Batch' } },
    { itemId: 'b', updates: { title: 'Batch' } },
  ]);
  const edit = updateItemInLibrary(source, 'a', { title: 'Newer edit' });
  await expect(batch).rejects.toThrow('Could not save');
  await edit;
  expect(read('a').title).toBe('Newer edit');
  expect(read('b').title).toBeUndefined();
});

it('rolls back both JSON and Markdown after a single cache/write failure', async () => {
  const original = mockFiles.get('a.json');
  mockFiles.set('a.md', 'Original Markdown');
  jest.mocked(upsertCachedItems).mockImplementationOnce(() => {
    throw new Error('cache');
  });
  await expect(updateItemInLibrary(source, 'a', { text: 'Changed' })).rejects.toThrow(
    'Could not save'
  );
  expect(mockFiles.get('a.json')).toBe(original);
  expect(mockFiles.get('a.md')).toBe('Original Markdown');
  expect(clearSourceCache).toHaveBeenCalledWith('local');
});

it('queues imports behind an edit even when two sources alias the same physical folder', async () => {
  let release!: () => void;
  mockReadGate = new Promise((resolve) => {
    release = resolve;
  });
  const edit = updateItemInLibrary(source, 'a', { title: 'First edit' });
  await Promise.resolve();
  const imported = addTextItemToLibrary(
    { kind: 'folder', uri: 'file:///library' },
    'Imported note'
  );
  await Promise.resolve();
  expect([...mockFiles.keys()].filter((name) => name.endsWith('.json'))).toHaveLength(3);
  release();
  await edit;
  const item = await imported;
  expect(read('a').title).toBe('First edit');
  expect(mockFiles.has(`${item.id}.json`)).toBe(true);
});
