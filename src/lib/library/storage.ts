import { assertRequestActive } from '@/lib/cancellation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

import { parseItem } from './parse';
import { coordinateLibraryOperation } from './operations';
import { mapLimited, mapSettledLimited } from './concurrency';
import { createReloadCoordinator } from './reloads';
import { parseArticleMarkdown, serializeArticleMarkdown } from './articleMarkdown';
import { articleContentId, articleSummaryText } from './articleSummary';
import { TRACKABLE_TYPES } from './activity';
import { normalizeRelatedIds } from './related';
import { parseAudioWaveform } from './audioWaveform';
import { isQuoteText } from './quotes';
import { resolveUrlMetadata, type ResolvedMetadata } from './metadata';
import {
  clearSourceCache,
  getAllCachedItems,
  getCachedMtimes,
  removeCachedItems,
  upsertCachedItems,
} from './cache';
import {
  IMAGES_DIR,
  PDFS_DIR,
  VIDEOS_DIR,
  AUDIOS_DIR,
  SCHEMA_VERSION,
  type ArticleItem,
  type BookItem,
  type GameItem,
  type ImageItem,
  type ImageRef,
  type LibraryItem,
  type LinkItem,
  type MovieItem,
  type TvShowItem,
  type MusicItem,
  type NoteItem,
  type PdfItem,
  type PdfRef,
  type VideoItem,
  type AudioItem,
  type QuoteItem,
  type RedditItem,
  type TikTokItem,
  type TweetItem,
  type YouTubeItem,
} from './types';

// The native module won't exist if running in Expo Go.
let LocusLibraryAccess: {
  bookmarkFolder: (uri: string) => string | null;
  resolveBookmark: (base64: string) => string | null;
} | null = null;

try {
  LocusLibraryAccess =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../../../modules/locus-library-access/src/LocusLibraryAccessModule').default;
} catch {
  // Fallback for environments without custom native modules
}

/**
 * Where the library is read from.
 *
 * - `local`: `<App Documents>/Library`. With `enableFileSharing` this shows up in
 *   the Files app under "On My iPhone › Locus" and in Finder when the phone is
 *   plugged in, so you can drop files in by hand.
 * - `folder`: any folder the user picked with the system document picker,
 *   including folders inside iCloud Drive. iOS grants security-scoped access for
 *   the current session only (see README notes on persisting it).
 */
export type LibrarySource =
  | { kind: 'local'; name?: string }
  | { kind: 'folder'; uri: string; bookmark?: string; name?: string };

export type SavedFolder = {
  id: string;
  name: string;
  source: LibrarySource;
  lastOpenedAt: number;
};

export const LOCAL_LIBRARY_NAME = 'Library';

export function getFolderDisplayName(source: LibrarySource): string {
  if (source.name) return source.name;
  if (source.kind === 'local') return LOCAL_LIBRARY_NAME;
  try {
    const cleaned = source.uri.replace(/\/+$/, '');
    const segment = cleaned.split('/').pop();
    if (segment) return decodeURIComponent(segment);
  } catch {
    // fallback
  }
  return 'Folder';
}

export function getLibraryDirectory(source: LibrarySource): Directory {
  return source.kind === 'local'
    ? new Directory(Paths.document, LOCAL_LIBRARY_NAME)
    : new Directory(source.uri);
}

export function getSourceId(source: LibrarySource): string {
  return source.kind === 'local' ? 'local' : source.uri;
}

function getLibraryOperationKey(source: LibrarySource): string {
  return getLibraryDirectory(source).uri.replace(/\/+$/, '');
}

function queuedLibraryOperation<Args extends unknown[], Result>(
  work: (source: LibrarySource, ...args: Args) => Promise<Result>
) {
  return (source: LibrarySource, ...args: Args): Promise<Result> =>
    coordinateLibraryOperation(getLibraryOperationKey(source), () => work(source, ...args));
}

const STORAGE_KEY = 'locus:librarySource';
const RECENT_FOLDERS_KEY = 'locus:recentFolders';
const FOLDERS_FILE_NAME = '.locus-folders.json';
const LEGACY_FOLDERS_FILE_NAME = '.astera-folders.json';
const FOLDERS_SCHEMA_VERSION = 1;

function getLegacyFoldersKey(source: LibrarySource): string {
  return `locus:folders:${getSourceId(source)}`;
}

function parseFolderNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((name): name is string => typeof name === 'string');
}

/**
 * Loads user-created folder names from the library directory. Existing names
 * stored in AsyncStorage are migrated on first read so they become part of the
 * same portable library as the item JSON files.
 */
export async function getLibraryFolders(source: LibrarySource): Promise<string[]> {
  const root = getLibraryDirectory(source);
  const foldersFile = new File(root, FOLDERS_FILE_NAME);
  const legacyFoldersFile = new File(root, LEGACY_FOLDERS_FILE_NAME);
  const metadataFile = foldersFile.exists ? foldersFile : legacyFoldersFile;

  if (metadataFile.exists) {
    const parsed: unknown = JSON.parse(await metadataFile.text());
    if (
      parsed &&
      typeof parsed === 'object' &&
      'version' in parsed &&
      parsed.version === FOLDERS_SCHEMA_VERSION &&
      'folders' in parsed
    ) {
      const folders = parseFolderNames(parsed.folders);
      if (metadataFile === legacyFoldersFile) await saveLibraryFolders(source, folders);
      return folders;
    }
    throw new Error('The folder metadata file has an unsupported format.');
  }

  let legacyFolders: string[] = [];
  try {
    const legacy = await AsyncStorage.getItem(getLegacyFoldersKey(source));
    legacyFolders = parseFolderNames(legacy ? JSON.parse(legacy) : []);
  } catch (error) {
    console.warn('Failed to read legacy folder metadata', error);
  }

  if (legacyFolders.length > 0) {
    await saveLibraryFolders(source, legacyFolders);
  }
  return legacyFolders;
}

/** Saves user-created folder names next to the library's item JSON files. */
export async function saveLibraryFolders(source: LibrarySource, names: string[]): Promise<void> {
  const root = getLibraryDirectory(source);
  if (!root.exists) root.create({ intermediates: true, idempotent: true });

  const foldersFile = new File(root, FOLDERS_FILE_NAME);
  if (!foldersFile.exists) {
    foldersFile.create({ intermediates: true, overwrite: true });
  }
  foldersFile.write(JSON.stringify({ version: FOLDERS_SCHEMA_VERSION, folders: names }, null, 2));
}

export const DEFAULT_LOCAL_FOLDER: SavedFolder = {
  id: 'local',
  name: 'App Library',
  source: { kind: 'local', name: 'App Library' },
  lastOpenedAt: 0,
};

export async function getSavedLibrarySource(): Promise<LibrarySource | null> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (!saved) return null;

    const parsed: LibrarySource = JSON.parse(saved);
    if (parsed.kind === 'local') return { kind: 'local', name: parsed.name || 'App Library' };

    if (parsed.kind === 'folder') {
      if (parsed.bookmark && LocusLibraryAccess) {
        const uri = LocusLibraryAccess.resolveBookmark(parsed.bookmark);
        if (uri) {
          return { kind: 'folder', uri, bookmark: parsed.bookmark, name: parsed.name };
        }
      }
      return parsed;
    }
  } catch (e) {
    console.warn('Failed to load library source', e);
  }
  return null;
}

export async function saveLibrarySource(source: LibrarySource) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(source));
  } catch (e) {
    console.warn('Failed to save library source', e);
  }
}

export function resolveFolderSource(source: LibrarySource): LibrarySource {
  if (source.kind === 'folder' && source.bookmark && LocusLibraryAccess) {
    try {
      const uri = LocusLibraryAccess.resolveBookmark(source.bookmark);
      if (uri) {
        return { ...source, uri };
      }
    } catch (e) {
      console.warn('Failed to resolve bookmark', e);
    }
  }
  return source;
}

export async function getRecentFolders(): Promise<SavedFolder[]> {
  try {
    const saved = await AsyncStorage.getItem(RECENT_FOLDERS_KEY);
    if (!saved) {
      const lastSource = await getSavedLibrarySource();
      if (lastSource?.kind === 'folder') {
        const initial: SavedFolder[] = [
          {
            id: lastSource.uri,
            name: getFolderDisplayName(lastSource),
            source: lastSource,
            lastOpenedAt: Date.now(),
          },
          DEFAULT_LOCAL_FOLDER,
        ];
        await AsyncStorage.setItem(RECENT_FOLDERS_KEY, JSON.stringify(initial));
        return initial;
      }
      return [DEFAULT_LOCAL_FOLDER];
    }
    const parsed: SavedFolder[] = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [DEFAULT_LOCAL_FOLDER];

    if (!parsed.some((f) => f.id === 'local' || f.source.kind === 'local')) {
      parsed.push(DEFAULT_LOCAL_FOLDER);
    }
    return parsed;
  } catch (e) {
    console.warn('Failed to load recent folders', e);
    return [DEFAULT_LOCAL_FOLDER];
  }
}

export async function saveRecentFolder(source: LibrarySource): Promise<SavedFolder[]> {
  try {
    const list = await getRecentFolders();
    const id = source.kind === 'local' ? 'local' : source.uri;
    const name = source.name || getFolderDisplayName(source);
    const updatedSource = { ...source, name };

    const filtered = list.filter((f) => f.id !== id);
    const entry: SavedFolder = {
      id,
      name,
      source: updatedSource,
      lastOpenedAt: Date.now(),
    };

    const nextList = [entry, ...filtered];
    await AsyncStorage.setItem(RECENT_FOLDERS_KEY, JSON.stringify(nextList));
    return nextList;
  } catch (e) {
    console.warn('Failed to save recent folder', e);
    return [];
  }
}

export async function removeRecentFolder(id: string): Promise<SavedFolder[]> {
  try {
    clearSourceCache(id);
    const list = await getRecentFolders();
    const filtered = list.filter((f) => f.id !== id);
    if (!filtered.some((f) => f.id === 'local')) {
      filtered.push(DEFAULT_LOCAL_FOLDER);
    }
    await AsyncStorage.setItem(RECENT_FOLDERS_KEY, JSON.stringify(filtered));
    return filtered;
  } catch (e) {
    console.warn('Failed to remove recent folder', e);
    return [];
  }
}

/** Opens the system folder picker (Files / iCloud Drive). Throws if cancelled. */
export async function pickLibraryFolder(): Promise<LibrarySource> {
  const dir = await Directory.pickDirectoryAsync();
  const bookmark = LocusLibraryAccess?.bookmarkFolder(dir.uri) ?? undefined;
  const name = dir.name || getFolderDisplayName({ kind: 'folder', uri: dir.uri });
  const source: LibrarySource = { kind: 'folder', uri: dir.uri, bookmark, name };
  await saveLibrarySource(source);
  await saveRecentFolder(source);
  return source;
}

export type LoadIssue = { file: string; reason: string };

export type LoadResult = {
  items: LibraryItem[];
  /** Files that exist but could not be parsed. */
  issues: LoadIssue[];
  /** iCloud files that are not downloaded to this device yet. */
  pendingDownloads: number;
};

/**
 * Reads every `*.json` file at the root of the library folder, using an expo-sqlite
 * cache indexed by file modification time (`lastModified`).
 * Only files that are newly added or whose modification time changed are read from disk.
 * Unchanged files are served instantaneously from SQLite.
 */
const requestLibraryLoad = createReloadCoordinator<LoadResult>();

export function loadLibrary(source: LibrarySource): Promise<LoadResult> {
  return requestLibraryLoad(getSourceId(source), () =>
    coordinateLibraryOperation(getLibraryOperationKey(source), () => loadLibraryUnqueued(source))
  );
}

async function loadLibraryUnqueued(source: LibrarySource): Promise<LoadResult> {
  const root = getLibraryDirectory(source);
  const sourceId = getSourceId(source);

  if (!root.exists) {
    if (source.kind === 'local') root.create({ intermediates: true, idempotent: true });
    removeCachedItems(sourceId, Array.from(getCachedMtimes(sourceId).keys()));
    return { items: [], issues: [], pendingDownloads: 0 };
  }

  const entries = root.list();
  let pendingDownloads = 0;
  const jsonFiles: File[] = [];

  for (const entry of entries) {
    if (!(entry instanceof File)) continue;
    // iCloud keeps not-yet-downloaded files as hidden `.name.json.icloud` placeholders.
    if (entry.name.startsWith('.') && entry.name.endsWith('.json.icloud')) {
      pendingDownloads++;
      continue;
    }
    if (entry.name.startsWith('.') || !entry.name.toLowerCase().endsWith('.json')) continue;
    jsonFiles.push(entry);
  }

  const cachedMtimes = getCachedMtimes(sourceId);
  const currentDiskIds = new Set<string>();

  type FileToRead = {
    file: File;
    id: string;
    mtime: number;
  };

  const filesToRead: FileToRead[] = [];

  for (const file of jsonFiles) {
    const fileName = file.name;
    const id = fileName.slice(0, -5); // strip .json
    currentDiskIds.add(id);

    // Get file modification time
    let mtime = 0;
    try {
      mtime =
        file.lastModified ??
        (file as unknown as { modificationTime?: number }).modificationTime ??
        0;
    } catch {
      mtime = 0;
    }

    const cachedMtime = cachedMtimes.get(id);
    if (cachedMtime === undefined || cachedMtime !== mtime) {
      filesToRead.push({ file, id, mtime });
    }
  }

  // Find files that were removed from disk and purge them from cache
  const deletedIds: string[] = [];
  for (const cachedId of cachedMtimes.keys()) {
    if (!currentDiskIds.has(cachedId)) {
      deletedIds.push(cachedId);
    }
  }
  if (deletedIds.length > 0) {
    removeCachedItems(sourceId, deletedIds);
  }

  // Read only changed / new files from disk
  const issues: LoadIssue[] = [];
  if (filesToRead.length > 0) {
    const readResults = await mapSettledLimited(filesToRead, async ({ file, id, mtime }) => {
      const rawJson = await file.text();
      return { id, mtime, rawJson, item: parseItem(JSON.parse(rawJson)) };
    });

    const entriesToUpsert: {
      id: string;
      mtime: number;
      rawJson: string;
      item: LibraryItem;
    }[] = [];

    readResults.forEach((result, i) => {
      const { file, id } = filesToRead[i];
      if (result.status === 'fulfilled') {
        entriesToUpsert.push(result.value);
      } else {
        issues.push({ file: file.name, reason: errorMessage(result.reason) });
        // If file could not be parsed, remove any stale cached entry
        removeCachedItems(sourceId, [id]);
      }
    });

    if (entriesToUpsert.length > 0) {
      upsertCachedItems(sourceId, entriesToUpsert);
    }
  }

  // Load all items from SQLite cache
  const { items: cachedItems, corruptIds } = getAllCachedItems(sourceId);
  if (corruptIds.length > 0) {
    removeCachedItems(sourceId, corruptIds);
  }

  // Resolve image references relative to this library's root
  const articleMigrations: { id: string; mtime: number; rawJson: string; item: LibraryItem }[] = [];
  const items = await mapLimited(cachedItems, async (item) => {
    if (item.type === 'article' && item.readingContent?.length && !item.readingContentFile) {
      try {
        const jsonFile = new File(root, `${item.id}.json`);
        if (jsonFile.exists) {
          const raw = JSON.parse(await jsonFile.text());
          const markdownFile = new File(root, `${item.id}.md`);
          markdownFile.create({ intermediates: true, overwrite: true });
          markdownFile.write(serializeArticleMarkdown(item.readingContent));
          const migratedRaw = {
            ...raw,
            readingContentFile: `${item.id}.md`,
            readingContentVersion: 2,
          };
          delete migratedRaw.readingContent;
          const rawJson = JSON.stringify(migratedRaw, null, 2);
          jsonFile.write(rawJson);
          item.readingContentFile = `${item.id}.md`;
          item.readingContentVersion = 2;
          articleMigrations.push({
            id: item.id,
            mtime: jsonFile.lastModified ?? Date.now(),
            rawJson,
            item,
          });
        }
      } catch {
        // Keep the cached extracted content usable if companion-file migration fails.
      }
    }
    if (item.type === 'article' && item.readingContentFile) {
      try {
        const markdownFile = new File(root, item.readingContentFile);
        if (markdownFile.exists) {
          item.readingContent = parseArticleMarkdown(await markdownFile.text());
          item.readingContentVersion ??= 2;
        }
      } catch {
        // Leave the item usable; the reader can retry fetching the article if needed.
      }
    }
    return resolveImages(item, root);
  });
  upsertCachedItems(sourceId, articleMigrations);

  return { items, issues, pendingDownloads };
}

/** Turns `images/foo.jpg` into an absolute `file://` URI; leaves URLs untouched. */
export function resolveImageRef(ref: ImageRef, root: Directory): string {
  if (/^(https?:|data:|file:)/i.test(ref)) return ref;
  const relative = ref.replace(/^\.?\//, '');
  return new File(root, relative).uri;
}

/** Turns `pdfs/foo.pdf` into an absolute `file://` URI; leaves URLs untouched. */
export function resolvePdfRef(ref: PdfRef, root: Directory): string {
  if (/^(https?:|data:|file:)/i.test(ref)) return ref;
  const relative = ref.replace(/^\.?\//, '');
  return new File(root, relative).uri;
}

export function resolveImages(item: LibraryItem, root: Directory): LibraryItem {
  const r = (ref: ImageRef) => resolveImageRef(ref, root);
  switch (item.type) {
    case 'image':
      return { ...item, image: r(item.image), images: item.images?.map(r) };
    case 'pdf':
      return { ...item, pdf: resolvePdfRef(item.pdf, root) };
    case 'video':
      return { ...item, video: resolvePdfRef(item.video, root) };
    case 'audio':
      return { ...item, audio: resolvePdfRef(item.audio, root) };
    case 'link':
      return { ...item, favicon: r(item.favicon) };
    case 'article':
    case 'youtube':
    case 'tiktok':
      return { ...item, thumbnail: r(item.thumbnail) };
    case 'tweet':
      return {
        ...item,
        avatar: r(item.avatar),
        images: item.images?.map(r),
        video: item.video
          ? {
              ...item.video,
              thumbnail: item.video.thumbnail ? r(item.video.thumbnail) : undefined,
            }
          : undefined,
      };
    case 'reddit':
      return {
        ...item,
        subredditAvatar: r(item.subredditAvatar),
        image: item.image ? r(item.image) : undefined,
      };
    case 'book':
      return {
        ...item,
        cover: item.cover ? r(item.cover) : undefined,
      };
    case 'music':
      return {
        ...item,
        cover: r(item.cover),
      };
    case 'movie':
      return {
        ...item,
        poster: r(item.poster),
        backdrop: item.backdrop ? r(item.backdrop) : undefined,
      };
    case 'tvshow':
      return {
        ...item,
        poster: r(item.poster),
        backdrop: item.backdrop ? r(item.backdrop) : undefined,
        seasons: item.seasons.map((season) => ({
          ...season,
          poster: season.poster ? r(season.poster) : undefined,
        })),
      };
    case 'game':
      return {
        ...item,
        cover: r(item.cover),
      };
    default:
      return item;
  }
}

export function getImagesDirectory(source: LibrarySource): Directory {
  return new Directory(getLibraryDirectory(source), IMAGES_DIR);
}

export function getPdfsDirectory(source: LibrarySource): Directory {
  return new Directory(getLibraryDirectory(source), PDFS_DIR);
}

export function getVideosDirectory(source: LibrarySource): Directory {
  return new Directory(getLibraryDirectory(source), VIDEOS_DIR);
}

export function getAudiosDirectory(source: LibrarySource): Directory {
  return new Directory(getLibraryDirectory(source), AUDIOS_DIR);
}

export type PickedAudioAsset = {
  uri: string;
  durationMs?: number;
  fileName?: string;
  waveform?: number[];
};

export const addAudioToLibrary = queuedLibraryOperation(async function addAudioToLibrary(
  source: LibrarySource,
  asset: PickedAudioAsset,
  options?: { title?: string; note?: string; tags?: string[]; autoTags?: string[] }
): Promise<AudioItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) root.create({ intermediates: true, idempotent: true });
  const dir = getAudiosDirectory(source);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const id = generateId();
  const extension = (asset.fileName ?? asset.uri.split(/[?#]/)[0].split('/').pop() ?? '')
    .split('.')
    .pop()
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const fileName = `${id}.${extension || 'm4a'}`;
  const destination = new File(dir, fileName);
  const sourceFile = new File(asset.uri);
  try {
    await sourceFile.copy(destination, { overwrite: true });
  } catch {
    const buffer = await sourceFile.arrayBuffer();
    destination.create({ intermediates: true, overwrite: true });
    destination.write(new Uint8Array(buffer));
  }
  const waveform = parseAudioWaveform(asset.waveform);
  const now = new Date().toISOString();
  const item: AudioItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'audio',
    audio: `${AUDIOS_DIR}/${fileName}`,
    ...(options?.title?.trim() ? { title: options.title.trim() } : {}),
    ...(options?.note?.trim() ? { note: options.note.trim() } : {}),
    ...(options?.tags?.filter(Boolean).length ? { tags: options.tags.filter(Boolean) } : {}),
    ...(options?.autoTags?.filter(Boolean).length
      ? { autoTags: options.autoTags.filter(Boolean) }
      : {}),
    ...(asset.durationMs ? { durationMs: asset.durationMs } : {}),
    ...(waveform ? { waveform } : {}),
    createdAt: now,
    updatedAt: now,
  };
  const jsonFile = new File(root, `${id}.json`);
  jsonFile.create({ intermediates: true, overwrite: true });
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);
  upsertCachedItems(getSourceId(source), [
    { id, mtime: jsonFile.lastModified ?? Date.now(), rawJson: jsonText, item },
  ]);
  return item;
});

export type PickedVideoAsset = { uri: string; fileName?: string | null; fileSize?: number | null };

export type AddVideoOptions = {
  title?: string;
  note?: string;
  tags?: string[];
  autoTags?: string[];
};

export const addVideoToLibrary = queuedLibraryOperation(async function addVideoToLibrary(
  source: LibrarySource,
  asset: PickedVideoAsset,
  options?: AddVideoOptions
): Promise<VideoItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) root.create({ intermediates: true, idempotent: true });
  const dir = getVideosDirectory(source);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const id = generateId();
  const ext =
    asset.fileName
      ?.split('.')
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'mp4';
  const fileName = `${id}.${ext}`;
  const destination = new File(dir, fileName);
  const sourceFile = new File(asset.uri);
  try {
    await sourceFile.copy(destination, { overwrite: true });
  } catch {
    const buffer = await sourceFile.arrayBuffer();
    destination.create({ intermediates: true, overwrite: true });
    destination.write(new Uint8Array(buffer));
  }
  const now = new Date().toISOString();
  const item: VideoItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'video',
    video: `${VIDEOS_DIR}/${fileName}`,
    ...(asset.fileName ? { originalFileName: asset.fileName } : {}),
    ...(options?.title?.trim() || asset.fileName?.replace(/\.[^.]+$/, '')
      ? { title: options?.title?.trim() || asset.fileName?.replace(/\.[^.]+$/, '') }
      : {}),
    ...(options?.note?.trim() ? { note: options.note.trim() } : {}),
    ...(options?.tags?.filter(Boolean).length ? { tags: options.tags.filter(Boolean) } : {}),
    ...(options?.autoTags?.filter(Boolean).length
      ? { autoTags: options.autoTags.filter(Boolean) }
      : {}),
    ...(asset.fileSize ? { fileSize: asset.fileSize } : {}),
    createdAt: now,
    updatedAt: now,
  };
  const jsonFile = new File(root, `${id}.json`);
  jsonFile.create({ intermediates: true, overwrite: true });
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  const mtime = jsonFile.lastModified ?? Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);
  return item;
});

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

export type PickedImageAsset = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  assetId?: string | null;
};

export type AddImageOptions = {
  title?: string;
  note?: string;
  tags?: string[];
  autoTags?: string[];
};

/**
 * Copies a picked image into the library's `images/` folder and writes the
 * corresponding `<id>.json` metadata file to the root of the library.
 */
export const addImageToLibrary = queuedLibraryOperation(async function addImageToLibrary(
  source: LibrarySource,
  asset: PickedImageAsset | PickedImageAsset[],
  options?: AddImageOptions
): Promise<ImageItem> {
  const assets = Array.isArray(asset) ? asset.slice(0, 10) : [asset];
  if (assets.length === 0) throw new Error('Select at least one image.');
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }

  const imagesDir = getImagesDirectory(source);
  if (!imagesDir.exists) {
    imagesDir.create({ intermediates: true, idempotent: true });
  }

  const id = generateId();

  const getExtension = (asset: PickedImageAsset) => {
    let ext = 'jpg';
    if (asset.fileName && asset.fileName.includes('.')) {
      const parts = asset.fileName.split('.');
      const potentialExt = parts[parts.length - 1].toLowerCase();
      if (potentialExt && potentialExt.length <= 5 && /^[a-z0-9]+$/.test(potentialExt)) {
        ext = potentialExt;
      }
    } else if (asset.mimeType) {
      const mimeMap: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/heic': 'heic',
        'image/heif': 'heif',
        'image/svg+xml': 'svg',
      };
      if (mimeMap[asset.mimeType]) ext = mimeMap[asset.mimeType];
    } else if (asset.uri.includes('.')) {
      const cleanUri = asset.uri.split('?')[0];
      const parts = cleanUri.split('.');
      const potentialExt = parts[parts.length - 1].toLowerCase();
      if (potentialExt && potentialExt.length <= 5 && /^[a-z0-9]+$/.test(potentialExt)) {
        ext = potentialExt;
      }
    }
    return ext;
  };
  const relativeImagePaths: string[] = [];
  for (const [index, pickedAsset] of assets.entries()) {
    const imageFileName = `${id}${index ? `-${index + 1}` : ''}.${getExtension(pickedAsset)}`;
    const targetImageFile = new File(imagesDir, imageFileName);
    const sourceFile = new File(pickedAsset.uri);
    try {
      await sourceFile.copy(targetImageFile, { overwrite: true });
    } catch (copyError) {
      console.warn('sourceFile.copy failed, using arrayBuffer copy fallback', copyError);
      const buffer = await sourceFile.arrayBuffer();
      if (!targetImageFile.exists) {
        targetImageFile.create({ intermediates: true, overwrite: true });
      }
      targetImageFile.write(new Uint8Array(buffer));
    }
    relativeImagePaths.push(`${IMAGES_DIR}/${imageFileName}`);
  }

  const now = new Date().toISOString();
  const trimmedTitle = options?.title?.trim();
  const trimmedNote = options?.note?.trim();
  const tags = options?.tags?.filter(Boolean);
  const autoTags = options?.autoTags?.filter(Boolean);

  const item: ImageItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'image',
    image: relativeImagePaths[0],
    ...(relativeImagePaths.length > 1 ? { images: relativeImagePaths } : {}),
    ...(trimmedTitle ? { title: trimmedTitle } : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(tags && tags.length > 0 ? { tags } : {}),
    ...(autoTags && autoTags.length > 0 ? { autoTags } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) {
    jsonFile.create({ intermediates: true, overwrite: true });
  }
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  // Update SQLite cache immediately with modification time
  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);

  return item;
});

export type PickedPdfAsset = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
};

export type AddPdfOptions = {
  title?: string;
  note?: string;
  tags?: string[];
  autoTags?: string[];
};

/**
 * Copies a picked PDF into the library's `pdfs/` folder and writes the
 * corresponding `<id>.json` metadata file to the root of the library.
 */
export const addPdfToLibrary = queuedLibraryOperation(async function addPdfToLibrary(
  source: LibrarySource,
  asset: PickedPdfAsset,
  options?: AddPdfOptions
): Promise<PdfItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }

  const pdfsDir = getPdfsDirectory(source);
  if (!pdfsDir.exists) {
    pdfsDir.create({ intermediates: true, idempotent: true });
  }

  const id = generateId();

  let ext = 'pdf';
  if (asset.fileName && asset.fileName.includes('.')) {
    const parts = asset.fileName.split('.');
    const potentialExt = parts[parts.length - 1].toLowerCase();
    if (potentialExt === 'pdf') {
      ext = 'pdf';
    }
  }

  const pdfFileName = `${id}.${ext}`;
  const relativePdfPath = `${PDFS_DIR}/${pdfFileName}`;

  const sourceFile = new File(asset.uri);
  const targetPdfFile = new File(pdfsDir, pdfFileName);

  try {
    await sourceFile.copy(targetPdfFile, { overwrite: true });
  } catch (copyError) {
    console.warn('sourceFile.copy failed, using arrayBuffer copy fallback', copyError);
    const buffer = await sourceFile.arrayBuffer();
    if (!targetPdfFile.exists) {
      targetPdfFile.create({ intermediates: true, overwrite: true });
    }
    targetPdfFile.write(new Uint8Array(buffer));
  }

  const fileSize =
    typeof asset.fileSize === 'number' && asset.fileSize > 0 ? asset.fileSize : targetPdfFile.size;

  const now = new Date().toISOString();
  const trimmedTitle =
    options?.title?.trim() ||
    (asset.fileName ? asset.fileName.replace(/\.pdf$/i, '').trim() : undefined);
  const trimmedNote = options?.note?.trim();
  const tags = options?.tags?.filter(Boolean);
  const autoTags = options?.autoTags?.filter(Boolean);

  const item: PdfItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'pdf',
    pdf: relativePdfPath,
    ...(asset.fileName ? { originalFileName: asset.fileName } : {}),
    ...(fileSize > 0 ? { fileSize } : {}),
    ...(trimmedTitle ? { title: trimmedTitle } : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(tags && tags.length > 0 ? { tags } : {}),
    ...(autoTags && autoTags.length > 0 ? { autoTags } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) {
    jsonFile.create({ intermediates: true, overwrite: true });
  }
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  // Update SQLite cache immediately with modification time
  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);

  return item;
});

/**
 * Creates a note or quote item file in the root of the library folder.
 * Automatically verifies if the text is a quote (starts and ends with ") or a note.
 */
export const addTextItemToLibrary = queuedLibraryOperation(async function addTextItemToLibrary(
  source: LibrarySource,
  rawText: string,
  title?: string,
  options?: {
    tags?: string[];
    autoTags?: string[];
    linkedItemId?: string;
    forceNote?: boolean;
    author?: string;
  }
): Promise<NoteItem | QuoteItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }

  const trimmed = rawText.trim();
  const isQuote = !options?.forceNote && isQuoteText(trimmed);

  const cleanText = isQuote ? trimmed.slice(1, -1).trim() : trimmed;
  const itemType: 'quote' | 'note' = isQuote ? 'quote' : 'note';

  const id = generateId();
  const now = new Date().toISOString();

  const item: NoteItem | QuoteItem = {
    id,
    version: SCHEMA_VERSION,
    type: itemType,
    text: cleanText,
    ...(title ? { title } : {}),
    ...(isQuote && options?.author?.trim() ? { author: options.author.trim() } : {}),
    ...(options?.tags && options.tags.length > 0 ? { tags: options.tags } : {}),
    ...(options?.autoTags && options.autoTags.length > 0 ? { autoTags: options.autoTags } : {}),
    ...(options?.linkedItemId ? { linkedItemId: options.linkedItemId } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) {
    jsonFile.create({ intermediates: true, overwrite: true });
  }
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  if (itemType === 'note') {
    const markdownFile = new File(root, `${id}.md`);
    markdownFile.create({ intermediates: true, overwrite: true });
    markdownFile.write(cleanText);
  }

  // Update SQLite cache immediately with modification time
  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);

  return item;
});

export type LinkUploadItem =
  LinkItem | ArticleItem | YouTubeItem | TikTokItem | RedditItem | TweetItem;

/**
 * Loads metadata for the given URL and saves it as a link, youtube, reddit,
 * tweet, or article .json item file in the root of the library folder.
 */
export const addLinkItemToLibrary = queuedLibraryOperation(async function addLinkItemToLibrary(
  source: LibrarySource,
  url: string,
  options?: {
    tags?: string[];
    autoTags?: string[];
    note?: string;
    title?: string;
    preloadedMetadata?: ResolvedMetadata;
  }
): Promise<LinkUploadItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }

  const metadata = options?.preloadedMetadata ?? (await resolveUrlMetadata(url));
  const id = generateId();
  const now = new Date().toISOString();

  let item: LinkUploadItem;
  switch (metadata.type) {
    case 'youtube':
      item = {
        id,
        version: SCHEMA_VERSION,
        type: 'youtube',
        progressStatus: 'want',
        url: metadata.url,
        title: metadata.title,
        thumbnail: metadata.thumbnail,
        createdAt: now,
        updatedAt: now,
      };
      break;
    case 'tiktok':
      item = {
        id,
        version: SCHEMA_VERSION,
        type: 'tiktok',
        url: metadata.url,
        title: metadata.title,
        thumbnail: metadata.thumbnail,
        createdAt: now,
        updatedAt: now,
      };
      break;
    case 'reddit':
      item = {
        id,
        version: SCHEMA_VERSION,
        type: 'reddit',
        url: metadata.url,
        subreddit: metadata.subreddit,
        subredditAvatar: metadata.subredditAvatar,
        title: metadata.title,
        ...(metadata.text ? { text: metadata.text } : {}),
        ...(metadata.image ? { image: metadata.image } : {}),
        createdAt: now,
        updatedAt: now,
      };
      break;
    case 'tweet':
      item = {
        id,
        version: SCHEMA_VERSION,
        type: 'tweet',
        url: metadata.url,
        author: metadata.author,
        avatar: metadata.avatar,
        text: metadata.text,
        ...(metadata.images?.length ? { images: metadata.images } : {}),
        ...(metadata.video ? { video: metadata.video } : {}),
        createdAt: now,
        updatedAt: now,
      };
      break;
    case 'article':
      item = {
        id,
        version: SCHEMA_VERSION,
        type: 'article',
        progressStatus: 'want',
        url: metadata.url,
        title: metadata.title,
        origin: metadata.origin,
        thumbnail: metadata.thumbnail,
        createdAt: now,
        updatedAt: now,
      };
      break;
    case 'link':
      item = {
        id,
        version: SCHEMA_VERSION,
        type: 'link',
        url: metadata.url,
        siteTitle: metadata.siteTitle,
        description: metadata.description,
        favicon: metadata.favicon,
        createdAt: now,
        updatedAt: now,
      };
      break;
  }

  if (options?.tags?.length) {
    item.tags = options.tags;
  }
  if (options?.autoTags?.length) {
    item.autoTags = options.autoTags;
  }
  if (options?.note) {
    item.note = options.note;
  }
  if (options?.title) {
    if (item.type !== 'tweet') {
      item.title = options.title;
    }
  }

  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) {
    jsonFile.create({ intermediates: true, overwrite: true });
  }
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  // Update SQLite cache immediately with modification time
  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);

  return item;
});

export const addBookItemToLibrary = queuedLibraryOperation(async function addBookItemToLibrary(
  source: LibrarySource,
  book: {
    isbn: string;
    title: string;
    authors: string[];
    cover?: string;
    coverAspectRatio?: number;
    description?: string;
    publisher?: string;
    publishedDate?: string;
    pageCount?: number;
    url?: string;
  },
  options?: {
    tags?: string[];
    autoTags?: string[];
    note?: string;
  }
): Promise<BookItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }

  const id = generateId();
  const now = new Date().toISOString();

  const item: BookItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'book',
    progressStatus: 'want',
    isbn: book.isbn,
    title: book.title,
    authors: book.authors,
    ...(book.cover ? { cover: book.cover } : {}),
    ...(typeof book.coverAspectRatio === 'number'
      ? { coverAspectRatio: book.coverAspectRatio }
      : {}),
    ...(book.description ? { description: book.description } : {}),
    ...(book.publisher ? { publisher: book.publisher } : {}),
    ...(book.publishedDate ? { publishedDate: book.publishedDate } : {}),
    ...(book.pageCount ? { pageCount: book.pageCount } : {}),
    ...(book.url ? { url: book.url } : {}),
    ...(options?.tags?.length ? { tags: options.tags } : {}),
    ...(options?.autoTags?.length ? { autoTags: options.autoTags } : {}),
    ...(options?.note ? { note: options.note } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) {
    jsonFile.create({ intermediates: true, overwrite: true });
  }
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);

  return item;
});

export const addMusicItemToLibrary = queuedLibraryOperation(async function addMusicItemToLibrary(
  source: LibrarySource,
  music: {
    musicKind: 'song' | 'album';
    title: string;
    artist: string;
    album?: string;
    cover: string;
    previewUrl?: string;
    externalUrl?: string;
    durationMs?: number;
    releaseDate?: string;
    genre?: string;
  },
  options?: {
    tags?: string[];
    autoTags?: string[];
    note?: string;
  }
): Promise<MusicItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }

  const id = generateId();
  const now = new Date().toISOString();

  const item: MusicItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'music',
    musicKind: music.musicKind,
    title: music.title,
    artist: music.artist,
    cover: music.cover,
    ...(music.album ? { album: music.album } : {}),
    ...(music.previewUrl ? { previewUrl: music.previewUrl } : {}),
    ...(music.externalUrl ? { externalUrl: music.externalUrl } : {}),
    ...(music.durationMs ? { durationMs: music.durationMs } : {}),
    ...(music.releaseDate ? { releaseDate: music.releaseDate } : {}),
    ...(music.genre ? { genre: music.genre } : {}),
    ...(options?.tags?.length ? { tags: options.tags } : {}),
    ...(options?.autoTags?.length ? { autoTags: options.autoTags } : {}),
    ...(options?.note ? { note: options.note } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) {
    jsonFile.create({ intermediates: true, overwrite: true });
  }
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);

  return item;
});

export type AddMovieOptions = {
  tmdbId: number;
  title: string;
  originalTitle?: string;
  poster: string;
  backdrop?: string;
  releaseDate?: string;
  releaseYear?: string;
  overview?: string;
  voteAverage?: number;
  genres?: string[];
  director?: string;
  runtime?: number;
  cast?: MovieItem['cast'];
};

export const addMovieItemToLibrary = queuedLibraryOperation(async function addMovieItemToLibrary(
  source: LibrarySource,
  movie: AddMovieOptions,
  options?: {
    tags?: string[];
    autoTags?: string[];
    note?: string;
  }
): Promise<MovieItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }

  const id = generateId();
  const now = new Date().toISOString();

  const item: MovieItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'movie',
    progressStatus: 'want',
    tmdbId: movie.tmdbId,
    title: movie.title.trim(),
    poster: movie.poster,
    ...(movie.originalTitle ? { originalTitle: movie.originalTitle } : {}),
    ...(movie.backdrop ? { backdrop: movie.backdrop } : {}),
    ...(movie.releaseDate ? { releaseDate: movie.releaseDate } : {}),
    ...(movie.releaseYear ? { releaseYear: movie.releaseYear } : {}),
    ...(movie.overview ? { overview: movie.overview } : {}),
    ...(typeof movie.voteAverage === 'number' ? { voteAverage: movie.voteAverage } : {}),
    ...(movie.genres && movie.genres.length > 0 ? { genres: movie.genres } : {}),
    ...(movie.director ? { director: movie.director } : {}),
    ...(typeof movie.runtime === 'number' ? { runtime: movie.runtime } : {}),
    ...(movie.cast && movie.cast.length > 0 ? { cast: movie.cast } : {}),
    ...(options?.tags && options.tags.length > 0 ? { tags: options.tags } : {}),
    ...(options?.autoTags && options.autoTags.length > 0 ? { autoTags: options.autoTags } : {}),
    ...(options?.note ? { note: options.note } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) {
    jsonFile.create({ intermediates: true, overwrite: true });
  }
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);

  return item;
});

export type AddTvShowOptions = Pick<TvShowItem, 'tmdbId' | 'title' | 'poster' | 'seasons'> &
  Partial<
    Pick<
      TvShowItem,
      | 'originalTitle'
      | 'backdrop'
      | 'firstAirDate'
      | 'releaseYear'
      | 'overview'
      | 'voteAverage'
      | 'genres'
    >
  >;

export const addTvShowItemToLibrary = queuedLibraryOperation(async function addTvShowItemToLibrary(
  source: LibrarySource,
  show: AddTvShowOptions,
  options?: { tags?: string[]; autoTags?: string[]; note?: string }
): Promise<TvShowItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) root.create({ intermediates: true, idempotent: true });
  const id = generateId();
  const now = new Date().toISOString();
  const item: TvShowItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'tvshow',
    progressStatus: 'want',
    tmdbId: show.tmdbId,
    title: show.title.trim(),
    poster: show.poster,
    seasons: show.seasons.map((season) => ({ ...season, progressStatus: 'want' as const })),
    ...(show.originalTitle ? { originalTitle: show.originalTitle } : {}),
    ...(show.backdrop ? { backdrop: show.backdrop } : {}),
    ...(show.firstAirDate ? { firstAirDate: show.firstAirDate } : {}),
    ...(show.releaseYear ? { releaseYear: show.releaseYear } : {}),
    ...(show.overview ? { overview: show.overview } : {}),
    ...(typeof show.voteAverage === 'number' ? { voteAverage: show.voteAverage } : {}),
    ...(show.genres?.length ? { genres: show.genres } : {}),
    ...(options?.tags?.length ? { tags: options.tags } : {}),
    ...(options?.autoTags?.length ? { autoTags: options.autoTags } : {}),
    ...(options?.note ? { note: options.note } : {}),
    createdAt: now,
    updatedAt: now,
  };
  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) jsonFile.create({ intermediates: true, overwrite: true });
  jsonFile.write(JSON.stringify(item, null, 2));
  const mtime = jsonFile.lastModified ?? Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: JSON.stringify(item), item }]);
  return item;
});

export type AddGameOptions = {
  rawgId?: number;
  title: string;
  cover: string;
  platforms?: string[];
  genres?: string[];
  released?: string;
  releaseYear?: string;
  rating?: number;
  metacritic?: number;
  description?: string;
  developers?: string[];
  publishers?: string[];
  esrbRating?: string;
  website?: string;
};

export const addGameItemToLibrary = queuedLibraryOperation(async function addGameItemToLibrary(
  source: LibrarySource,
  game: AddGameOptions,
  options?: {
    tags?: string[];
    autoTags?: string[];
    note?: string;
  }
): Promise<GameItem> {
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    root.create({ intermediates: true, idempotent: true });
  }

  const id = generateId();
  const now = new Date().toISOString();

  const item: GameItem = {
    id,
    version: SCHEMA_VERSION,
    type: 'game',
    progressStatus: 'want',
    title: game.title.trim(),
    cover: game.cover,
    ...(typeof game.rawgId === 'number' ? { rawgId: game.rawgId } : {}),
    ...(game.platforms && game.platforms.length > 0 ? { platforms: game.platforms } : {}),
    ...(game.genres && game.genres.length > 0 ? { genres: game.genres } : {}),
    ...(game.released ? { released: game.released } : {}),
    ...(game.releaseYear ? { releaseYear: game.releaseYear } : {}),
    ...(typeof game.rating === 'number' ? { rating: game.rating } : {}),
    ...(typeof game.metacritic === 'number' ? { metacritic: game.metacritic } : {}),
    ...(game.description ? { description: game.description } : {}),
    ...(game.developers && game.developers.length > 0 ? { developers: game.developers } : {}),
    ...(game.publishers && game.publishers.length > 0 ? { publishers: game.publishers } : {}),
    ...(game.esrbRating ? { esrbRating: game.esrbRating } : {}),
    ...(game.website ? { website: game.website } : {}),
    ...(options?.tags && options.tags.length > 0 ? { tags: options.tags } : {}),
    ...(options?.autoTags && options.autoTags.length > 0 ? { autoTags: options.autoTags } : {}),
    ...(options?.note ? { note: options.note } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const jsonFile = new File(root, `${id}.json`);
  if (!jsonFile.exists) {
    jsonFile.create({ intermediates: true, overwrite: true });
  }
  const jsonText = JSON.stringify(item, null, 2);
  jsonFile.write(jsonText);

  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  upsertCachedItems(getSourceId(source), [{ id, mtime, rawJson: jsonText, item }]);

  return item;
});

export type DeletedImageBackup = {
  fileName: string;
  bytes: Uint8Array;
};

export type DeletedPdfBackup = {
  fileName: string;
  bytes: Uint8Array;
};

export type DeletedItemBackup = {
  id: string;
  jsonText: string;
  images?: DeletedImageBackup[];
  pdfs?: DeletedPdfBackup[];
  videos?: { fileName: string; bytes: Uint8Array }[];
  audios?: { fileName: string; bytes: Uint8Array }[];
  readingMarkdown?: string;
  sourceId?: string;
  recoveryDirectory?: string;
  files?: { path: string; uri: string }[];
};

function extractImageRefsFromItem(item: unknown): string[] {
  if (!item || typeof item !== 'object') return [];
  const rec = item as Record<string, unknown>;
  const refs: string[] = [];

  const add = (val: unknown) => {
    if (typeof val === 'string' && val.trim().length > 0) {
      refs.push(val.trim());
    }
  };

  add(rec.image);
  add(rec.favicon);
  add(rec.thumbnail);
  add(rec.avatar);
  add(rec.subredditAvatar);
  add(rec.cover);
  add(rec.poster);
  add(rec.backdrop);

  if (Array.isArray(rec.images)) {
    for (const img of rec.images) {
      add(img);
    }
  }

  return refs;
}

function getItemImageFileNames(
  parsed: Record<string, unknown>,
  availableImageFiles: File[],
  imagesDirUri: string
): Set<string> {
  const result = new Set<string>();
  const refs = extractImageRefsFromItem(parsed);
  const normalizedImagesDir = imagesDirUri.replace(/\/+$/, '');

  for (const ref of refs) {
    if (/^(https?:|data:)/i.test(ref)) continue;

    const clean = ref.split('?')[0].split('#')[0];

    // If it's a file URI inside imagesDir
    if (clean.startsWith('file:') && clean.startsWith(normalizedImagesDir + '/')) {
      const fileName = decodeURIComponent(clean.slice(normalizedImagesDir.length + 1));
      result.add(fileName);
      continue;
    }

    // Relative path like "images/xyz.jpg" or "./images/xyz.jpg"
    const relative = clean.replace(/^\.?\//, '');
    if (relative.startsWith(`${IMAGES_DIR}/`)) {
      const fileName = decodeURIComponent(relative.slice(IMAGES_DIR.length + 1));
      result.add(fileName);
      continue;
    }

    // Direct filename match in imagesDir
    const directMatch = availableImageFiles.find((f) => f.name === relative || f.name === clean);
    if (directMatch) {
      result.add(directMatch.name);
    }
  }

  // Check if any file in imagesDir starts with `${parsed.id}.` (e.g. `<id>.jpg`)
  if (typeof parsed.id === 'string' && parsed.id) {
    const idPrefix = `${parsed.id}.`;
    for (const f of availableImageFiles) {
      if (f.name.startsWith(idPrefix)) {
        result.add(f.name);
      }
    }
  }

  return result;
}

function extractPdfRefsFromItem(item: unknown): string[] {
  if (!item || typeof item !== 'object') return [];
  const rec = item as Record<string, unknown>;
  const refs: string[] = [];

  if (typeof rec.pdf === 'string' && rec.pdf.trim().length > 0) {
    refs.push(rec.pdf.trim());
  }

  return refs;
}

function getItemPdfFileNames(
  parsed: Record<string, unknown>,
  availablePdfFiles: File[],
  pdfsDirUri: string
): Set<string> {
  const result = new Set<string>();
  const refs = extractPdfRefsFromItem(parsed);
  const normalizedPdfsDir = pdfsDirUri.replace(/\/+$/, '');

  for (const ref of refs) {
    if (/^(https?:|data:)/i.test(ref)) continue;

    const clean = ref.split('?')[0].split('#')[0];

    // If it's a file URI inside pdfsDir
    if (clean.startsWith('file:') && clean.startsWith(normalizedPdfsDir + '/')) {
      const fileName = decodeURIComponent(clean.slice(normalizedPdfsDir.length + 1));
      result.add(fileName);
      continue;
    }

    // Relative path like "pdfs/xyz.pdf" or "./pdfs/xyz.pdf"
    const relative = clean.replace(/^\.?\//, '');
    if (relative.startsWith(`${PDFS_DIR}/`)) {
      const fileName = decodeURIComponent(relative.slice(PDFS_DIR.length + 1));
      result.add(fileName);
      continue;
    }

    // Direct filename match in pdfsDir
    const directMatch = availablePdfFiles.find((f) => f.name === relative || f.name === clean);
    if (directMatch) {
      result.add(directMatch.name);
    }
  }

  // Check if any file in pdfsDir starts with `${parsed.id}.` (e.g. `<id>.pdf`)
  if (typeof parsed.id === 'string' && parsed.id) {
    const idPrefix = `${parsed.id}.`;
    for (const f of availablePdfFiles) {
      if (f.name.startsWith(idPrefix)) {
        result.add(f.name);
      }
    }
  }

  return result;
}

/**
 * Deletes multiple cards from the library and returns backups of their JSON contents
 * (and any deleted image/pdf files) so they can be restored if needed.
 */
export class LibraryRecoveryError extends Error {
  constructor(
    message: string,
    public backups: DeletedItemBackup[],
    public failedIds: string[]
  ) {
    super(message);
    this.name = 'LibraryRecoveryError';
  }
}

/** Copy everything before deleting anything; the undo payload contains paths, not media bytes. */
export function deleteItemsFromLibrary(
  source: LibrarySource,
  itemIds: string[]
): Promise<DeletedItemBackup[]> {
  return coordinateLibraryOperation(getLibraryOperationKey(source), async () => {
    const root = getLibraryDirectory(source);
    if (!root.exists || !itemIds.length) return [];
    const selected = new Set(itemIds);
    const records: { id: string; jsonText: string; paths: Set<string> }[] = [];
    const directories = [IMAGES_DIR, PDFS_DIR, VIDEOS_DIR, AUDIOS_DIR].map((name) => {
      const directory = new Directory(root, name);
      return {
        name,
        directory,
        files: directory.exists
          ? directory.list().filter((entry): entry is File => entry instanceof File)
          : [],
      };
    });
    for (const file of root.list()) {
      if (!(file instanceof File) || file.name.startsWith('.') || !file.name.endsWith('.json'))
        continue;
      // Unknown references in an unreadable card must not cause shared media to be removed.
      const jsonText = await file.text();
      const raw = JSON.parse(jsonText);
      if (!raw || typeof raw.id !== 'string' || file.name !== `${raw.id}.json`) {
        throw new Error('Could not safely inspect every card. No files were deleted.');
      }
      const paths = new Set<string>();
      const markdown = new File(root, `${raw.id}.md`);
      const text = `${typeof raw.text === 'string' ? raw.text : ''}\n${markdown.exists ? await markdown.text() : ''}`;
      const imageRefs = [...text.matchAll(/!\[[^\]]*\]\((images\/[^\s)]+)\)/g)].map(
        (match) => match[1]
      );
      const images = directories[0];
      for (const name of getItemImageFileNames(
        { ...raw, images: [...(Array.isArray(raw.images) ? raw.images : []), ...imageRefs] },
        images.files,
        images.directory.uri
      )) {
        if (images.files.some((entry) => entry.name === name)) paths.add(`${IMAGES_DIR}/${name}`);
      }
      const pdfs = directories[1];
      for (const name of getItemPdfFileNames(raw, pdfs.files, pdfs.directory.uri)) {
        if (pdfs.files.some((entry) => entry.name === name)) paths.add(`${PDFS_DIR}/${name}`);
      }
      for (const [field, index] of [
        ['video', 2],
        ['audio', 3],
      ] as const) {
        const ref = raw[field];
        if (typeof ref !== 'string' || /^(https?:|data:)/i.test(ref)) continue;
        const directory = directories[index];
        for (const entry of directory.files) {
          if (ref === `${directory.name}/${entry.name}` || ref === entry.uri)
            paths.add(`${directory.name}/${entry.name}`);
        }
      }
      // Include nested references (article blocks, note images and future card fields).
      // False positives retain an extra file, which is safer than deleting a shared asset.
      for (const directory of directories) {
        for (const asset of directory.files) {
          const path = `${directory.name}/${asset.name}`;
          if (jsonText.includes(path) || jsonText.includes(asset.uri) || text.includes(path))
            paths.add(path);
        }
      }
      if (markdown.exists) paths.add(`${raw.id}.md`);
      records.push({ id: raw.id, jsonText, paths });
    }
    const targets = records.filter((record) => selected.has(record.id));
    if (!targets.length) return [];
    const retained = new Set(
      records.filter((record) => !selected.has(record.id)).flatMap((record) => [...record.paths])
    );
    const folder = new Directory(root, '.locus-trash', generateId());
    folder.create({ intermediates: true, idempotent: true });
    const copies = new Map<string, string>();
    const backups: DeletedItemBackup[] = [];
    // Preparation failure leaves all original files untouched.
    try {
      for (const record of targets) {
        const files: { path: string; uri: string }[] = [];
        for (const path of record.paths) {
          let uri = copies.get(path);
          if (!uri) {
            const original = new File(root, path);
            const copy = new File(folder, `asset-${copies.size}`);
            await original.copy(copy);
            if (!copy.exists || copy.size !== original.size)
              throw new Error('Backup copy was incomplete');
            uri = copy.uri;
            copies.set(path, uri);
          }
          files.push({ path, uri });
        }
        backups.push({
          id: record.id,
          jsonText: record.jsonText,
          sourceId: getSourceId(source),
          recoveryDirectory: folder.uri,
          files,
        });
      }
      const manifest = new File(folder, 'manifest.json');
      manifest.create();
      manifest.write(JSON.stringify({ version: 1, backups }));
    } catch {
      try {
        folder.delete();
      } catch {
        /* Originals are intact even if temporary cleanup fails. */
      }
      throw new Error('Could not prepare a complete backup. No files were deleted.');
    }
    try {
      for (const record of targets) {
        const file = new File(root, `${record.id}.json`);
        if (!file.exists || (await file.text()) !== record.jsonText)
          throw new Error('Card changed during deletion');
        file.delete();
      }
      for (const path of copies.keys()) {
        if (!retained.has(path)) new File(root, path).delete();
      }
      removeCachedItems(
        getSourceId(source),
        targets.map((record) => record.id)
      );
      return backups;
    } catch {
      try {
        clearSourceCache(getSourceId(source));
      } catch {
        /* The next refresh can retry the cache. */
      }
      throw new LibraryRecoveryError(
        'Some files could not be deleted. Restore the selection to recover all files.',
        backups,
        targets.map((record) => record.id)
      );
    }
  });
}

export function releaseDeletedItemBackups(
  source: LibrarySource,
  backups: DeletedItemBackup[]
): void {
  const root = getLibraryDirectory(source);
  const prefix = new Directory(root, '.locus-trash').uri.replace(/\/$/, '') + '/';
  for (const uri of new Set(backups.map((backup) => backup.recoveryDirectory))) {
    const normalized = uri?.replace(/\/+$/, '');
    if (
      !normalized ||
      !normalized.startsWith(prefix) ||
      normalized.slice(prefix.length).includes('/')
    )
      continue;
    const directory = new Directory(normalized);
    try {
      if (directory.exists) directory.delete();
    } catch {
      /* Retaining a backup is safer than losing recovery. */
    }
  }
}

export function restoreItemsToLibrary(
  source: LibrarySource,
  backups: DeletedItemBackup[]
): Promise<void> {
  return coordinateLibraryOperation(getLibraryOperationKey(source), async () => {
    const root = getLibraryDirectory(source);
    if (!root.exists) throw new Error('Library directory not found');
    const failed: DeletedItemBackup[] = [];
    for (const backup of backups) {
      try {
        if (backup.sourceId && backup.sourceId !== getSourceId(source))
          throw new Error('Wrong library');
        if (!backup.id || /[\\/\0]/.test(backup.id) || backup.id === '.' || backup.id === '..')
          throw new Error('Invalid backup');
        const raw = JSON.parse(backup.jsonText);
        const parsed = parseItem(raw);
        if (parsed.id !== backup.id) throw new Error('Invalid backup');
        const json = new File(root, `${backup.id}.json`);
        if (json.exists && (await json.text()) !== backup.jsonText)
          throw new Error('Card changed since deletion');
        // Media first: a restored JSON must never point at a copy still waiting to be restored.
        for (const reference of backup.files ?? []) {
          if (
            !/^(?:(?:images|pdfs|videos|audios)\/[^/\\]+|[^/\\]+\.md)$/.test(reference.path) ||
            reference.path.includes('..')
          )
            throw new Error('Invalid backup path');
          const target = new File(root, reference.path);
          if (target.exists) continue;
          target.parentDirectory.create({ intermediates: true, idempotent: true });
          try {
            const original = new File(reference.uri);
            await original.copy(target);
            if (!target.exists || target.size !== original.size)
              throw new Error('Incomplete restore');
          } catch (error) {
            if (target.exists) target.delete();
            throw error;
          }
        }
        // Support undo payloads created by earlier versions during an active session.
        for (const [directory, entries] of [
          [IMAGES_DIR, backup.images],
          [PDFS_DIR, backup.pdfs],
          [VIDEOS_DIR, backup.videos],
          [AUDIOS_DIR, backup.audios],
        ] as const) {
          for (const asset of entries ?? []) {
            if (/[\\/]/.test(asset.fileName)) throw new Error('Invalid backup path');
            const file = new File(root, directory, asset.fileName);
            if (!file.exists) {
              file.parentDirectory.create({ intermediates: true, idempotent: true });
              file.create();
              file.write(asset.bytes);
            }
          }
        }
        const jsonText = backup.jsonText;
        const readingMarkdown =
          backup.readingMarkdown ??
          (parsed.type === 'article' && parsed.readingContent?.length
            ? serializeArticleMarkdown(parsed.readingContent)
            : undefined);
        if (readingMarkdown !== undefined) {
          const markdown = new File(root, `${backup.id}.md`);
          if (!markdown.exists) {
            markdown.create();
            markdown.write(readingMarkdown);
          }
        }
        if (!json.exists) {
          try {
            json.create();
            json.write(jsonText);
          } catch (error) {
            if (json.exists) json.delete();
            throw error;
          }
        }
        upsertCachedItems(getSourceId(source), [
          {
            id: backup.id,
            mtime: json.lastModified ?? Date.now(),
            rawJson: jsonText,
            item: parseItem(raw),
          },
        ]);
      } catch {
        failed.push(backup);
      }
    }
    if (failed.length) {
      try {
        clearSourceCache(getSourceId(source));
      } catch {
        /* Keep the disk backups for retry. */
      }
      throw new LibraryRecoveryError(
        'Could not restore every card. The remaining backups were kept; try again.',
        failed,
        failed.map((backup) => backup.id)
      );
    }
    releaseDeletedItemBackups(source, backups);
  });
}

/**
 * Deletes a single card's JSON file and related image from the library folder.
 */
export async function deleteItemFromLibrary(source: LibrarySource, itemId: string): Promise<void> {
  const backups = await deleteItemsFromLibrary(source, [itemId]);
  releaseDeletedItemBackups(source, backups);
}

/**
 * Updates an existing card's JSON file in the library folder and returns the resolved item.
 */
export type ItemUpdateGuard = {
  signal?: AbortSignal;
  article?: { url: string; contentId: string };
};

async function updateItemUnqueued(
  source: LibrarySource,
  itemId: string,
  updates: Partial<LibraryItem>,
  guard?: ItemUpdateGuard
): Promise<LibraryItem> {
  assertRequestActive(guard?.signal);
  const root = getLibraryDirectory(source);
  if (!root.exists) {
    throw new Error('Library directory not found');
  }

  const jsonFile = new File(root, `${itemId}.json`);
  if (!jsonFile.exists) {
    throw new Error(`Card ${itemId} not found`);
  }

  const text = await jsonFile.text();
  const rawItem = JSON.parse(text);

  if (guard?.article) {
    const parsed = parseItem(rawItem);
    if (parsed.type !== 'article' || parsed.url !== guard.article.url)
      throw new Error('Article changed');
    let blocks = parsed.readingContent;
    if (parsed.readingContentFile) {
      const markdown = new File(root, parsed.readingContentFile);
      blocks = markdown.exists ? parseArticleMarkdown(await markdown.text()) : undefined;
    }
    if (articleContentId(articleSummaryText(blocks)) !== guard.article.contentId)
      throw new Error('Article content changed');
  }
  assertRequestActive(guard?.signal);

  const now = new Date().toISOString();
  const updatedRaw = {
    ...rawItem,
    ...updates,
    id: itemId,
    updatedAt: now,
  };

  if (TRACKABLE_TYPES.includes(rawItem.type)) {
    if (updatedRaw.progressStatus !== 'completed') delete updatedRaw.completedAt;
    else if (rawItem.progressStatus !== 'completed') updatedRaw.completedAt = now;
    else if (rawItem.completedAt !== undefined) updatedRaw.completedAt = rawItem.completedAt;
    else delete updatedRaw.completedAt;
  }

  if (rawItem.type === 'note' && typeof updatedRaw.text === 'string') {
    const markdownFile = new File(root, `${itemId}.md`);
    markdownFile.create({ intermediates: true, overwrite: true });
    markdownFile.write(updatedRaw.text);
  }

  if (rawItem.type === 'article') {
    const articleUpdates = updates as Partial<ArticleItem>;
    const readingContent = Array.isArray(articleUpdates.readingContent)
      ? articleUpdates.readingContent
      : Array.isArray(updatedRaw.readingContent)
        ? updatedRaw.readingContent
        : undefined;
    if (readingContent?.length) {
      const markdownFile = new File(root, `${itemId}.md`);
      markdownFile.create({ intermediates: true, overwrite: true });
      markdownFile.write(serializeArticleMarkdown(readingContent));
      updatedRaw.readingContentFile = `${itemId}.md`;
      updatedRaw.readingContentVersion = articleUpdates.readingContentVersion === 5 ? 5 : 4;
      delete updatedRaw.readingContent;
    }
  }

  if (
    rawItem.image &&
    typeof rawItem.image === 'string' &&
    !rawItem.image.startsWith('file:') &&
    !rawItem.image.startsWith('http')
  ) {
    updatedRaw.image = rawItem.image;
  }
  if (
    rawItem.pdf &&
    typeof rawItem.pdf === 'string' &&
    !rawItem.pdf.startsWith('file:') &&
    !rawItem.pdf.startsWith('http')
  ) {
    updatedRaw.pdf = rawItem.pdf;
  }
  if (
    rawItem.thumbnail &&
    typeof rawItem.thumbnail === 'string' &&
    !rawItem.thumbnail.startsWith('file:') &&
    !rawItem.thumbnail.startsWith('http')
  ) {
    updatedRaw.thumbnail = rawItem.thumbnail;
  }
  if (
    rawItem.favicon &&
    typeof rawItem.favicon === 'string' &&
    !rawItem.favicon.startsWith('file:') &&
    !rawItem.favicon.startsWith('http')
  ) {
    updatedRaw.favicon = rawItem.favicon;
  }
  if (
    rawItem.cover &&
    typeof rawItem.cover === 'string' &&
    !rawItem.cover.startsWith('file:') &&
    !rawItem.cover.startsWith('http')
  ) {
    updatedRaw.cover = rawItem.cover;
  }

  if ('tags' in updates) {
    if (updates.tags && updates.tags.length > 0) {
      updatedRaw.tags = updates.tags.filter(Boolean);
    } else {
      delete updatedRaw.tags;
    }
  }

  if ('autoTags' in updates) {
    if (updates.autoTags && updates.autoTags.length > 0) {
      updatedRaw.autoTags = updates.autoTags.filter(Boolean);
    } else {
      delete updatedRaw.autoTags;
    }
  }

  const jsonText = JSON.stringify(updatedRaw, null, 2);
  if (guard) {
    // Do not overwrite edits or resurrect a card removed while reading its content.
    if (!jsonFile.exists || (await jsonFile.text()) !== text)
      throw new Error('Card changed during update');
    assertRequestActive(guard.signal);
  }
  jsonFile.write(jsonText);

  // Update SQLite cache
  const mtime =
    jsonFile.lastModified ??
    (jsonFile as unknown as { modificationTime?: number }).modificationTime ??
    Date.now();
  const parsedItem = parseItem(updatedRaw);
  if (parsedItem.type === 'article' && parsedItem.readingContentFile) {
    const markdownFile = new File(root, parsedItem.readingContentFile);
    if (markdownFile.exists) {
      parsedItem.readingContent = parseArticleMarkdown(await markdownFile.text());
      parsedItem.readingContentVersion ??= 2;
    }
  }
  const resolvedItem = resolveImages(parsedItem, root);
  upsertCachedItems(getSourceId(source), [
    { id: itemId, mtime, rawJson: jsonText, item: parsedItem },
  ]);

  return resolvedItem;
}

type LibraryItemUpdate = { itemId: string; updates: Partial<LibraryItem> };

type FileSnapshot = { file: File; existed: boolean; text?: string };

export function updateItemInLibrary(
  source: LibrarySource,
  itemId: string,
  updates: Partial<LibraryItem>,
  guard?: ItemUpdateGuard
): Promise<LibraryItem> {
  return coordinateLibraryOperation(getLibraryOperationKey(source), async () => {
    const items = await updateItemsUnqueued(source, [{ itemId, updates }], guard);
    return items[0];
  });
}

export function updateItemsInLibrary(
  source: LibrarySource,
  updates: LibraryItemUpdate[]
): Promise<LibraryItem[]> {
  return coordinateLibraryOperation(getLibraryOperationKey(source), () =>
    updateItemsUnqueued(source, updates)
  );
}

async function updateItemsUnqueued(
  source: LibrarySource,
  updates: LibraryItemUpdate[],
  guard?: ItemUpdateGuard
): Promise<LibraryItem[]> {
  if (updates.length === 0) return [];
  const root = getLibraryDirectory(source);
  if (!root.exists) throw new Error('Library directory not found');

  const snapshots: FileSnapshot[] = [];
  const seen = new Set<string>();
  for (const { itemId } of updates) {
    const jsonFile = new File(root, `${itemId}.json`);
    if (!jsonFile.exists) throw new Error(`Card ${itemId} not found`);
    const jsonText = await jsonFile.text();
    const raw = JSON.parse(jsonText);
    if (!seen.has(jsonFile.name)) {
      snapshots.push({ file: jsonFile, existed: true, text: jsonText });
      seen.add(jsonFile.name);
    }
    if (raw.type === 'note' || raw.type === 'article') {
      const markdownFile = new File(root, `${itemId}.md`);
      if (!seen.has(markdownFile.name)) {
        snapshots.push({
          file: markdownFile,
          existed: markdownFile.exists,
          text: markdownFile.exists ? await markdownFile.text() : undefined,
        });
        seen.add(markdownFile.name);
      }
    }
  }

  try {
    const updated: LibraryItem[] = [];
    for (const { itemId, updates: itemUpdates } of updates) {
      updated.push(await updateItemUnqueued(source, itemId, itemUpdates, guard));
    }
    return updated;
  } catch (error) {
    let restored = true;
    for (const snapshot of snapshots.reverse()) {
      try {
        if (snapshot.existed) snapshot.file.write(snapshot.text ?? '');
        else if (snapshot.file.exists) snapshot.file.delete();
      } catch {
        restored = false;
      }
    }
    try {
      clearSourceCache(getSourceId(source));
    } catch {
      restored = false;
    }
    throw new Error(
      restored
        ? `Could not save all card updates. ${errorMessage(error)}`
        : 'Could not save or restore every card update. Review the library and try again.'
    );
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function setRelatedItemsInLibrary(
  source: LibrarySource,
  itemId: string,
  relatedIds: string[]
): Promise<LibraryItem[]> {
  return coordinateLibraryOperation(getLibraryOperationKey(source), async () => {
    const root = getLibraryDirectory(source);
    if (!root.exists) throw new Error('Library directory not found');
    const records: { file: File; text: string; raw: Record<string, unknown>; item: LibraryItem }[] =
      [];
    for (const file of root.list()) {
      if (!(file instanceof File) || !file.name.endsWith('.json') || file.name.startsWith('.'))
        continue;
      const text = await file.text();
      let raw: Record<string, unknown>;
      let item: LibraryItem;
      try {
        raw = JSON.parse(text);
        item = parseItem(raw);
        if (item.type === 'article' && item.readingContentFile) {
          const markdownFile = new File(root, item.readingContentFile);
          if (markdownFile.exists) {
            item.readingContent = parseArticleMarkdown(await markdownFile.text());
            item.readingContentVersion ??= 2;
          }
        }
      } catch {
        // Unrelated invalid cards must not prevent access to valid local data.
        continue;
      }
      if (file.name !== `${item.id}.json`) continue;
      records.push({ file, text, raw, item });
    }
    const current = records.find((record) => record.item.id === itemId);
    if (!current) throw new Error('Card not found');
    const available = new Set(records.map((record) => record.item.id));
    const selected = new Set(normalizeRelatedIds(relatedIds, itemId));
    for (const id of selected) {
      if (!available.has(id)) throw new Error('A selected card is no longer available');
    }
    // Keep dangling references for delete/restore compatibility.
    const currentIds = [
      ...selected,
      ...(current.item.relatedItemIds ?? []).filter((id) => !available.has(id)),
    ];
    const changes = records.flatMap((record) => {
      const previous = record.item.relatedItemIds ?? [];
      const next =
        record === current
          ? currentIds
          : selected.has(record.item.id)
            ? [...new Set([...previous, itemId])]
            : previous.filter((id) => id !== itemId);
      if (previous.length === next.length && previous.every((id) => next.includes(id))) return [];
      const raw: Record<string, unknown> = { ...record.raw, updatedAt: new Date().toISOString() };
      if (next.length) raw.relatedItemIds = next;
      else delete raw.relatedItemIds;
      return [{ ...record, updatedRaw: raw, updatedText: JSON.stringify(raw, null, 2) }];
    });
    const attempted: typeof changes = [];
    try {
      for (const change of changes) {
        attempted.push(change);
        change.file.write(change.updatedText);
      }
      upsertCachedItems(
        getSourceId(source),
        changes.map((change) => ({
          id: change.item.id,
          mtime: change.file.lastModified ?? Date.now(),
          rawJson: change.updatedText,
          item: parseItem(change.updatedRaw),
        }))
      );
    } catch {
      let restored = true;
      for (const change of attempted.reverse()) {
        try {
          change.file.write(change.text);
        } catch {
          restored = false;
        }
      }
      // Force the subsequent reload to rebuild the cache from the actual files.
      try {
        clearSourceCache(getSourceId(source));
      } catch {
        restored = false;
      }
      throw new Error(
        restored
          ? 'Could not save related cards. Please try again.'
          : 'Could not save all related cards or restore every change. Review the current relationships and try again.'
      );
    }
    return changes.map((change) => resolveImages(parseItem(change.updatedRaw), root));
  });
}
