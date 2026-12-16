import { useLayoutEffect } from 'react';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';

type Subscription = { remove: () => void };

/** The slice of an expo-video player that playback coordination needs. */
export type CoordinatedPlayer = {
  playing: boolean;
  currentTime: number;
  status?: string;
  play: () => void;
  pause: () => void;
  addListener?: (event: any, listener: (payload: any) => void) => Subscription;
};

type Entry = {
  uri: string;
  player: CoordinatedPlayer;
  /** Player this one took playback over from, to hand it back on unmount. */
  handedOffFrom: Entry | null;
  subscriptions: Subscription[];
};

const entries: Entry[] = [];

function safely<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    // Released players throw on property access.
    return fallback;
  }
}

function isPlaying(entry: Entry) {
  return safely(() => entry.player.playing === true, false);
}

function pauseOthers(current: Entry) {
  for (const entry of entries) {
    if (entry !== current && isPlaying(entry)) {
      safely(() => entry.player.pause(), undefined);
    }
  }
}

/**
 * Seeks to `time` and optionally starts playback once the player has loaded,
 * because seeking an unloaded player is ignored on some platforms.
 */
function resumeAt(entry: Entry, time: number, play: boolean) {
  const apply = () => {
    safely(() => {
      if (time > 0) entry.player.currentTime = time;
      if (play) entry.player.play();
    }, undefined);
  };

  const status = safely(() => entry.player.status, undefined);
  if (status === undefined || status === 'readyToPlay' || !entry.player.addListener) {
    apply();
    return;
  }

  const subscription = entry.player.addListener('statusChange', ({ status: next }) => {
    if (next === 'readyToPlay') {
      subscription.remove();
      apply();
    }
  });
  entry.subscriptions.push(subscription);
}

/**
 * Registers a player so that only one video plays at a time, and so that a
 * newly mounted player for the same source (e.g. the card detail opened from
 * the board) takes over playback where the other one was. When that player
 * goes away, playback returns to the player it took over from.
 * Returns the unregister function.
 */
export function registerVideoPlayer(uri: string, player: CoordinatedPlayer): () => void {
  const entry: Entry = { uri, player, handedOffFrom: null, subscriptions: [] };

  const source = [...entries].reverse().find((candidate) => candidate.uri === uri) ?? null;
  if (source) {
    const wasPlaying = isPlaying(source);
    const time = safely(() => source.player.currentTime, 0);
    if (wasPlaying) safely(() => source.player.pause(), undefined);
    entry.handedOffFrom = source;
    if (wasPlaying || time > 0) resumeAt(entry, time, wasPlaying);
  }

  if (player.addListener) {
    entry.subscriptions.push(
      player.addListener('playingChange', ({ isPlaying: playing }) => {
        if (playing) pauseOthers(entry);
      })
    );
  }

  entries.push(entry);

  return () => {
    const index = entries.indexOf(entry);
    if (index === -1) return;
    entries.splice(index, 1);
    entry.subscriptions.forEach((subscription) => subscription.remove());

    for (const other of entries) {
      if (other.handedOffFrom === entry) other.handedOffFrom = entry.handedOffFrom;
    }

    const target = entry.handedOffFrom;
    if (target && entries.includes(target)) {
      const wasPlaying = isPlaying(entry);
      const time = safely(() => entry.player.currentTime, 0);
      if (wasPlaying) safely(() => entry.player.pause(), undefined);
      resumeAt(target, time, wasPlaying);
    }
  };
}

/**
 * `useVideoPlayer` plus playback coordination: one video at a time, and
 * playback follows a video between the board and the card detail.
 */
export function useCoordinatedVideoPlayer(
  uri: string,
  setup?: (player: VideoPlayer) => void
): VideoPlayer {
  const player = useVideoPlayer(uri, setup);

  // Layout effect: its cleanup runs before useVideoPlayer releases the player,
  // so the position can still be read and handed back.
  useLayoutEffect(() => registerVideoPlayer(uri, player), [uri, player]);

  return player;
}

/** Test helper. */
export function resetVideoPlaybackRegistry() {
  entries.splice(0, entries.length);
}
