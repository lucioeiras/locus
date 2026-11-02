import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { generateAutoTagsAsync, normalizeTag, type AutoTagInput } from '@/lib/tags/autoTags';
import { subscribeTagAISettings } from './tagSettings';
import type { TagGenerationStatus } from './externalTags';

/** A form owns cancellation and removed suggestions; library cache updates are not content edits. */
export function useAutoTagSession(visible: boolean, saving: boolean, contentKey: string) {
  const [feedback, setFeedback] = useState<{ key: string; status: TagGenerationStatus }>({
    key: contentKey,
    status: 'idle',
  });
  const state = useRef({ visible, saving, contentKey });
  const controller = useRef<AbortController | null>(null);
  const removed = useRef(new Set<string>());
  const sequence = useRef(0);
  const cancel = useCallback(() => {
    sequence.current += 1;
    controller.current?.abort();
    controller.current = null;
  }, []);
  useLayoutEffect(() => {
    state.current = { visible, saving, contentKey };
    cancel();
    if (!visible) removed.current.clear();
    return cancel;
  }, [visible, saving, contentKey, cancel]);
  useEffect(
    () =>
      subscribeTagAISettings(() => {
        cancel();
        setFeedback({ key: state.current.contentKey, status: 'idle' });
      }),
    [cancel]
  );

  const rememberRemovedTag = useCallback((tag: string) => {
    removed.current.add(normalizeTag(tag));
  }, []);
  const filterRemoved = useCallback(
    (tags: string[]) => tags.filter((tag) => !removed.current.has(normalizeTag(tag))),
    []
  );
  const generate = useCallback(
    async (input: AutoTagInput) => {
      if (!state.current.visible || state.current.saving) return [];
      // A repeated trigger for unchanged content can join the shared provider task.
      // Meaningful edits, close, save and configuration changes cancel in the lifecycle above.
      sequence.current += 1;
      const snapshot = state.current;
      const request = sequence.current;
      const active = controller.current ?? new AbortController();
      controller.current = active;
      const valid = () =>
        !active.signal.aborted &&
        request === sequence.current &&
        state.current.visible &&
        !state.current.saving &&
        snapshot.contentKey === state.current.contentKey;
      try {
        const tags = await generateAutoTagsAsync({
          ...input,
          signal: active.signal,
          onStatus: (next) => {
            if (valid()) setFeedback({ key: snapshot.contentKey, status: next });
          },
        });
        return valid() ? filterRemoved(tags) : [];
      } catch {
        return [];
      }
    },
    [filterRemoved]
  );
  const status = visible && !saving && feedback.key === contentKey ? feedback.status : 'idle';
  return { generate, status, rememberRemovedTag, filterRemoved, cancel };
}
