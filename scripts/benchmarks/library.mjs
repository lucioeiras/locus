// Opt-in local benchmark: no user library, network or test runner is used.
import { mock } from 'bun:test';
import { Database } from 'bun:sqlite';
import {
  mkdtempSync,
  mkdirSync,
  readdirSync,
  statSync,
  existsSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir, platform, arch, cpus } from 'node:os';

const scratch = mkdtempSync(join(tmpdir(), 'locus-benchmark-'));
let documentRoot = scratch;
const metrics = { activeReads: 0, peakReads: 0, queries: 0 };
const path = (parts) =>
  join(
    ...parts.map((part) =>
      typeof part === 'string'
        ? part.startsWith('file:')
          ? fileURLToPath(part)
          : part
        : fileURLToPath(part.uri)
    )
  );
class Directory {
  constructor(...parts) {
    this.path = path(parts);
  }
  get uri() {
    return pathToFileURL(this.path).href;
  }
  get exists() {
    return existsSync(this.path);
  }
  create() {
    mkdirSync(this.path, { recursive: true });
  }
  list() {
    return readdirSync(this.path, { withFileTypes: true }).map((entry) =>
      entry.isDirectory() ? new Directory(this, entry.name) : new File(this, entry.name)
    );
  }
}
class File {
  constructor(...parts) {
    this.path = path(parts);
  }
  get uri() {
    return pathToFileURL(this.path).href;
  }
  get name() {
    return basename(this.path);
  }
  get exists() {
    return existsSync(this.path);
  }
  get size() {
    return statSync(this.path).size;
  }
  get lastModified() {
    return statSync(this.path).mtimeMs;
  }
  get parentDirectory() {
    return new Directory(dirname(this.path));
  }
  create() {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, '');
  }
  write(text) {
    writeFileSync(this.path, text);
  }
  async text() {
    metrics.peakReads = Math.max(metrics.peakReads, ++metrics.activeReads);
    try {
      return await readFile(this.path, 'utf8');
    } finally {
      metrics.activeReads--;
    }
  }
  async copy(target) {
    await copyFile(this.path, target.path);
  }
  delete() {
    rmSync(this.path);
  }
}
const sqlite = new Database(join(scratch, 'index.sqlite'));
const db = {
  execSync: (sql) => sqlite.exec(sql),
  getAllSync: (sql, params = []) => {
    metrics.queries++;
    return sqlite.query(sql).all(...params);
  },
  runSync: (sql, params = []) => sqlite.query(sql).run(...params),
  withTransactionSync: (work) => sqlite.transaction(work)(),
  prepareSync: (sql) => {
    const statement = sqlite.prepare(sql);
    return {
      executeSync: (params) => statement.run(params),
      finalizeSync: () => statement.finalize(),
    };
  },
};
globalThis.__locusBenchmark = {
  File,
  Directory,
  Paths: {
    get document() {
      return documentRoot;
    },
  },
  db,
};
// Native platform adapters only; this script does not invoke Bun's test runner.
mock.module('expo-file-system', () => ({
  File,
  Directory,
  Paths: globalThis.__locusBenchmark.Paths,
}));
mock.module('expo-sqlite', () => ({ openDatabaseSync: () => db }));
mock.module('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));
mock.module('../../modules/locus-library-access/src/LocusLibraryAccessModule', () => ({
  default: null,
}));
const { loadLibrary } = await import('../../src/lib/library/storage.ts');
const cache = await import('../../src/lib/library/cache.ts');
const label = process.argv[2] ?? 'measurement';
const output = process.argv[3];
const report = {
  label,
  environment: {
    runtime: Bun.version,
    platform: platform(),
    arch: arch(),
    cpu: cpus()[0].model,
    sqlite: 'bun:sqlite',
    filesystem: 'node:fs adapter',
  },
  volumes: [],
};
let sampledRss = 0;
const sampleRss = () => {
  sampledRss = Math.max(sampledRss, process.memoryUsage().rss);
};
const timed = async (work) => {
  sampleRss();
  const start = performance.now();
  const value = await work();
  const ms = performance.now() - start;
  sampleRss();
  return { ms, value };
};
try {
  for (const count of [100, 1000, 10000]) {
    documentRoot = join(scratch, String(count));
    const root = join(documentRoot, 'Library');
    mkdirSync(join(root, 'images'), { recursive: true });
    for (let i = 0; i < count; i++) {
      const base = {
        id: `fixture-${i}`,
        version: 1,
        createdAt: new Date(1700000000000 + i * 1000).toISOString(),
        tags: ['fixture', `topic-${i % 50}`],
      };
      let card;
      if (i % 5 === 0) {
        card = {
          ...base,
          type: 'article',
          title: `Article term-${i % 50}`,
          url: `https://example.invalid/${i}`,
          thumbnail: `images/${i}.jpg`,
          readingContentFile: `${base.id}.md`,
          readingContentVersion: 4,
        };
        writeFileSync(
          join(root, `${base.id}.md`),
          '# Synthetic article\n\n' + 'Article body. '.repeat(160)
        );
      } else if (i % 5 === 1) {
        card = { ...base, type: 'image', title: `Image term-${i % 50}`, image: `images/${i}.jpg` };
      } else
        card = {
          ...base,
          type: 'note',
          title: `Note term-${i % 50}`,
          text: 'Synthetic note. '.repeat(160),
        };
      writeFileSync(join(root, `${base.id}.json`), JSON.stringify(card));
    }
    writeFileSync(join(root, 'invalid.json'), '{');
    writeFileSync(join(root, '.pending.json.icloud'), '');
    cache.clearSourceCache('local');
    metrics.peakReads = 0;
    metrics.queries = 0;
    sampledRss = 0;
    let lag = 0;
    let previous = performance.now();
    const interval = setInterval(() => {
      sampleRss();
      const now = performance.now();
      lag = Math.max(lag, now - previous - 10);
      previous = now;
    }, 10);
    const cold = await timed(() => loadLibrary({ kind: 'local' }));
    const warm = await timed(() => loadLibrary({ kind: 'local' }));
    const byId = new Map(warm.value.items.map((item) => [item.id, item]));
    const searches = [];
    for (const query of ['t', 'te', 'ter', 'term', 'term-47']) {
      const search = await timed(() =>
        cache.searchCachedItemIds
          ? cache
              .searchCachedItemIds('local', { searchQuery: query })
              .map((id) => byId.get(id))
              .filter(Boolean)
          : cache.searchCachedItems('local', { searchQuery: query })
      );
      searches.push(search.ms);
    }
    const addition = {
      id: 'imported',
      type: 'note',
      title: 'Imported note',
      text: 'Synthetic import',
      createdAt: '2026-01-01',
    };
    const imported = await timed(async () => {
      await writeFile(join(root, 'imported.json'), JSON.stringify(addition));
      return loadLibrary({ kind: 'local' });
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    clearInterval(interval);
    const row = {
      count,
      coldMs: cold.ms,
      warmMs: warm.ms,
      searchMeanMs: searches.reduce((a, b) => a + b, 0) / searches.length,
      searchMaxMs: Math.max(...searches),
      importMs: imported.ms,
      peakConcurrentReads: metrics.peakReads,
      eventLoopMaxLagMs: lag,
      sampledRssMiB: sampledRss / (1024 * 1024),
      validItems: cold.value.items.length,
      invalidFiles: cold.value.issues.length,
      pendingDownloads: cold.value.pendingDownloads,
    };
    report.volumes.push(row);
    console.log(JSON.stringify(row));
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  if (output) writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
} finally {
  sqlite.close();
  rmSync(scratch, { recursive: true, force: true });
  delete globalThis.__locusBenchmark;
}
