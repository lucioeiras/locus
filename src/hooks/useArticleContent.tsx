import { assertRequestActive } from '@/lib/cancellation';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import ArticleReaderDOM, {
  type ArticleReaderExtraction,
} from '@/components/card/ArticleReaderDOM.dom';
import type { ArticleItem } from '@/lib/library/types';

type Pending = {
  promise: Promise<ArticleReaderExtraction>;
  controller: AbortController;
  resolve: (value: ArticleReaderExtraction) => void;
  reject: (error: Error) => void;
  users: number;
  identity: string;
  html: Promise<string>;
};
const tasks = new Map<string, Pending>();
const extractingTasks = new WeakSet<Pending>();

function consume(task: Pending, signals: AbortSignal[]): Promise<ArticleReaderExtraction> {
  signals.forEach((signal) => assertRequestActive(signal));
  task.users += 1;
  return new Promise((resolve, reject) => {
    let finished = false;
    const finish = (operation: () => void) => {
      if (finished) return;
      finished = true;
      signals.forEach((signal) => signal.removeEventListener('abort', abort));
      task.users -= 1;
      if (!task.users) task.controller.abort();
      operation();
    };
    const abort = () => finish(() => reject(new Error('Cancelled')));
    signals.forEach((signal) => signal.addEventListener('abort', abort, { once: true }));
    task.promise.then(
      (value) => finish(() => resolve(value)),
      (error) => finish(() => reject(error))
    );
  });
}

/** Share fetch, extraction persistence and cancellation by library and article. */
export function useArticleContent(
  article: ArticleItem | undefined,
  libraryKey: string,
  save: (
    article: ArticleItem,
    extraction: ArticleReaderExtraction,
    signal: AbortSignal
  ) => Promise<void>
) {
  const current = useRef({ article, save, libraryKey });
  useLayoutEffect(() => {
    current.current = { article, save, libraryKey };
  }, [article, save, libraryKey]);
  const pending = useRef<Pending | null>(null);
  const localUsers = useRef(new Map<Pending, number>());
  const lifetime = useRef(new AbortController());
  const [document, setDocument] = useState<{ html: string; url: string; task: Pending } | null>(
    null
  );
  const identity = JSON.stringify([libraryKey, article?.id, article?.url]);

  useLayoutEffect(() => {
    lifetime.current = new AbortController();
    return () => {
      lifetime.current.abort();
      pending.current = null;
    };
  }, [identity]);
  useFocusEffect(
    useCallback(() => {
      if (lifetime.current.signal.aborted) lifetime.current = new AbortController();
      return () => lifetime.current.abort();
    }, [])
  );

  const load = useCallback(async (signal?: AbortSignal): Promise<ArticleReaderExtraction> => {
    assertRequestActive(signal);
    const active = lifetime.current.signal;
    assertRequestActive(active);
    const snapshot = current.current.article;
    if (!snapshot) throw new Error('Article unavailable');
    if (snapshot.readingContent?.length)
      return {
        blocks: snapshot.readingContent,
        author: snapshot.author,
        publishedAt: snapshot.publishedAt,
      };
    const key = JSON.stringify([current.current.libraryKey, snapshot.id, snapshot.url]);
    const signals = signal ? [signal, active] : [active];
    let task = tasks.get(key);
    if (task?.controller.signal.aborted) task = undefined;
    if (!task) {
      const controller = new AbortController();
      let resolve!: Pending['resolve'];
      let reject!: Pending['reject'];
      const promise = new Promise<ArticleReaderExtraction>((done, fail) => {
        resolve = done;
        reject = fail;
      });
      const created: Pending = {
        promise,
        controller,
        resolve,
        reject,
        users: 0,
        identity: key,
        html: Promise.resolve(''),
      };
      task = created;
      tasks.set(key, created);
      const timeout = setTimeout(() => controller.abort(), 45000);
      const abort = () => reject(new Error('Article loading cancelled or timed out'));
      controller.signal.addEventListener('abort', abort, { once: true });
      created.html = fetch(snapshot.url, {
        signal: controller.signal,
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      }).then(async (response) => {
        if (!response.ok) throw new Error('Could not load article');
        const html = await response.text();
        assertRequestActive(controller.signal);
        return html;
      });
      created.promise = promise.finally(() => {
        clearTimeout(timeout);
        controller.signal.removeEventListener('abort', abort);
        if (tasks.get(key) === created) tasks.delete(key);
      });
    }
    const shared = task;
    pending.current = shared;
    localUsers.current.set(shared, (localUsers.current.get(shared) ?? 0) + 1);
    void shared.html
      .then((html) => {
        if (!signals.some((value) => value.aborted) && pending.current === shared)
          setDocument({ html, url: snapshot.url, task: shared });
      })
      .catch(() => shared.reject(new Error('Could not load article')));
    return consume(shared, signals).finally(() => {
      const remaining = (localUsers.current.get(shared) ?? 1) - 1;
      if (remaining) localUsers.current.set(shared, remaining);
      else {
        localUsers.current.delete(shared);
        if (pending.current === shared) pending.current = null;
        setDocument((value) => (value?.task === shared ? null : value));
      }
    });
  }, []);

  const extracted = useCallback(
    async (extraction: ArticleReaderExtraction) => {
      const task = document?.task;
      if (
        !task ||
        task !== pending.current ||
        task.controller.signal.aborted ||
        extractingTasks.has(task)
      )
        return;
      const latest = current.current.article;
      if (
        !latest ||
        task.identity !== JSON.stringify([current.current.libraryKey, latest.id, latest.url])
      )
        return;
      extractingTasks.add(task);
      try {
        await current.current.save(latest, extraction, task.controller.signal);
        assertRequestActive(task.controller.signal);
        task.resolve(extraction);
      } catch {
        task.reject(new Error('Could not save article content'));
      }
    },
    [document]
  );
  const extractionFailed = useCallback(async () => {
    document?.task.reject(new Error('Could not extract article'));
  }, [document]);

  const loader = document ? (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
    >
      <ArticleReaderDOM
        key={identity}
        html={document.html}
        url={document.url}
        onExtracted={extracted}
        onError={extractionFailed}
        dom={{ style: { width: 1, height: 1 } }}
      />
    </View>
  ) : null;

  return { load, loader };
}
