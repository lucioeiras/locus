import {
  deleteItemsFromLibrary,
  restoreItemsToLibrary,
  LibraryRecoveryError,
} from '@/lib/library/storage';

const mockFiles = new Map<string, string>();
const mockDirectories = new Set<string>();
let mockFailure: ((operation: string, uri: string) => boolean) | undefined;
const root = 'file:///documents/Library';

jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('@/lib/library/metadata', () => ({}));
jest.mock('@/lib/library/cache', () => ({
  removeCachedItems: jest.fn(),
  upsertCachedItems: jest.fn(),
  clearSourceCache: jest.fn(),
}));
jest.mock('expo-file-system', () => {
  const path = (parts: unknown[]) =>
    parts
      .map((part) => (typeof part === 'string' ? part : (part as { uri: string }).uri))
      .join('/')
      .replace(/\/$/, '');
  const check = (operation: string, uri: string) => {
    if (mockFailure?.(operation, uri)) throw new Error('injected failure');
  };
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = path(parts);
    }
    get exists() {
      return mockDirectories.has(this.uri);
    }
    create() {
      mockDirectories.add(this.uri);
    }
    list() {
      return [...mockFiles.keys()]
        .filter(
          (uri) => uri.startsWith(this.uri + '/') && !uri.slice(this.uri.length + 1).includes('/')
        )
        .map((uri) => new File(uri));
    }
    delete() {
      for (const uri of mockFiles.keys()) if (uri.startsWith(this.uri + '/')) mockFiles.delete(uri);
      mockDirectories.delete(this.uri);
    }
  }
  class File {
    uri: string;
    lastModified = 100;
    constructor(...parts: unknown[]) {
      this.uri = path(parts);
    }
    get name() {
      return this.uri.split('/').pop()!;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    get size() {
      return mockFiles.get(this.uri)?.length ?? 0;
    }
    get parentDirectory() {
      return new Directory(this.uri.slice(0, this.uri.lastIndexOf('/')));
    }
    create() {
      mockFiles.set(this.uri, '');
    }
    async text() {
      return mockFiles.get(this.uri)!;
    }
    write(text: string) {
      check('write', this.uri);
      mockFiles.set(this.uri, text);
    }
    async copy(target: File) {
      check('copy', this.uri);
      if (!this.exists) throw new Error('missing');
      mockFiles.set(target.uri, mockFiles.get(this.uri)!);
    }
    delete() {
      check('delete', this.uri);
      mockFiles.delete(this.uri);
    }
  }
  return { Directory, File, Paths: { document: 'file:///documents' } };
});
const source = { kind: 'local' as const };
const put = (id: string, image = 'images/shared.jpg') => {
  mockFiles.set(
    `${root}/${id}.json`,
    JSON.stringify({ id, type: 'image', image, version: 1, createdAt: '2026-01-01' })
  );
};
beforeEach(() => {
  mockFiles.clear();
  mockDirectories.clear();
  mockFailure = undefined;
  mockDirectories.add(root);
  mockDirectories.add(`${root}/images`);
  mockFiles.set(`${root}/images/shared.jpg`, 'media bytes');
  put('a');
});

it('does not delete any originals if a disk backup cannot be prepared', async () => {
  const before = new Map(mockFiles);
  mockFailure = (operation) => operation === 'copy';
  await expect(deleteItemsFromLibrary(source, ['a'])).rejects.toThrow('No files were deleted');
  for (const [path, text] of before) expect(mockFiles.get(path)).toBe(text);
});

it('keeps shared media and restores each card without media bytes in the payload', async () => {
  put('b');
  const backups = await deleteItemsFromLibrary(source, ['a']);
  expect(mockFiles.has(`${root}/images/shared.jpg`)).toBe(true);
  expect(backups[0].images).toBeUndefined();
  await restoreItemsToLibrary(source, backups);
  expect(mockFiles.has(`${root}/a.json`)).toBe(true);
});

it('backs up a shared file once and permits retry after partial restore failure', async () => {
  put('b');
  const backups = await deleteItemsFromLibrary(source, ['a', 'b']);
  expect(backups[0].files?.[0].uri).toBe(backups[1].files?.[0].uri);
  expect(mockFiles.has(`${root}/images/shared.jpg`)).toBe(false);
  mockFailure = (operation, uri) => operation === 'write' && uri.endsWith('/b.json');
  await expect(restoreItemsToLibrary(source, backups)).rejects.toBeInstanceOf(LibraryRecoveryError);
  expect(mockFiles.has(`${root}/images/shared.jpg`)).toBe(true);
  mockFailure = undefined;
  await restoreItemsToLibrary(source, backups);
  expect(mockFiles.has(`${root}/a.json`)).toBe(true);
  expect(mockFiles.has(`${root}/b.json`)).toBe(true);
});

it('returns recoverable backups on a delete failure and does not overwrite later edits', async () => {
  mockFailure = (operation, uri) => operation === 'delete' && uri.endsWith('shared.jpg');
  let failure!: LibraryRecoveryError;
  try {
    await deleteItemsFromLibrary(source, ['a']);
  } catch (error) {
    failure = error as LibraryRecoveryError;
  }
  expect(failure).toBeInstanceOf(LibraryRecoveryError);
  mockFailure = undefined;
  await restoreItemsToLibrary(source, failure.backups);
  const later = JSON.stringify({ ...JSON.parse(failure.backups[0].jsonText), title: 'Newer edit' });
  mockFiles.set(`${root}/a.json`, later);
  await expect(restoreItemsToLibrary(source, failure.backups)).rejects.toBeInstanceOf(
    LibraryRecoveryError
  );
  expect(mockFiles.get(`${root}/a.json`)).toBe(later);
});

it('preserves media referenced from another note Markdown file', async () => {
  mockFiles.set(
    `${root}/note.json`,
    JSON.stringify({ id: 'note', type: 'note', text: '', createdAt: '2026-01-01' })
  );
  mockFiles.set(`${root}/note.md`, '![shared](images/shared.jpg "Caption")');
  await deleteItemsFromLibrary(source, ['a']);
  expect(mockFiles.has(`${root}/images/shared.jpg`)).toBe(true);
});

it('restores note companion Markdown before publishing its JSON', async () => {
  mockFiles.set(
    `${root}/a.json`,
    JSON.stringify({ id: 'a', type: 'note', text: 'Note', createdAt: '2026-01-01' })
  );
  mockFiles.set(`${root}/a.md`, 'Note');
  const backups = await deleteItemsFromLibrary(source, ['a']);
  await restoreItemsToLibrary(source, backups);
  expect(mockFiles.get(`${root}/a.md`)).toBe('Note');
});

it('can restore either of two separately deleted cards sharing one media file', async () => {
  put('b');
  const first = await deleteItemsFromLibrary(source, ['a']);
  const second = await deleteItemsFromLibrary(source, ['b']);
  expect(mockFiles.has(`${root}/images/shared.jpg`)).toBe(false);
  await restoreItemsToLibrary(source, first);
  expect(mockFiles.get(`${root}/images/shared.jpg`)).toBe('media bytes');
  expect(mockFiles.has(`${root}/a.json`)).toBe(true);
  expect(mockFiles.has(`${root}/b.json`)).toBe(false);
  await restoreItemsToLibrary(source, second);
  expect(mockFiles.has(`${root}/b.json`)).toBe(true);
});
