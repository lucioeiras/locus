import {
  registerVideoPlayer,
  resetVideoPlaybackRegistry,
  type CoordinatedPlayer,
} from '@/lib/media/videoPlayback';

type FakePlayer = CoordinatedPlayer & {
  emit: (event: string, payload: unknown) => void;
};

function createPlayer({
  playing = false,
  currentTime = 0,
  status = 'readyToPlay',
}: Partial<Pick<CoordinatedPlayer, 'playing' | 'currentTime' | 'status'>> = {}): FakePlayer {
  const listeners: Record<string, Set<(payload: any) => void>> = {};
  const player: FakePlayer = {
    playing,
    currentTime,
    status,
    play: jest.fn(() => {
      player.playing = true;
      player.emit('playingChange', { isPlaying: true });
    }),
    pause: jest.fn(() => {
      player.playing = false;
      player.emit('playingChange', { isPlaying: false });
    }),
    addListener: (event: string, listener: (payload: any) => void) => {
      (listeners[event] ??= new Set()).add(listener);
      return { remove: () => listeners[event]?.delete(listener) };
    },
    emit: (event, payload) => {
      listeners[event]?.forEach((listener) => listener(payload));
    },
  };
  return player;
}

describe('video playback coordination', () => {
  beforeEach(() => resetVideoPlaybackRegistry());

  it('hands a playing board video over to the detail player at the same position', () => {
    const board = createPlayer();
    registerVideoPlayer('https://video.mp4', board);
    board.play();
    board.currentTime = 12;

    const detail = createPlayer();
    registerVideoPlayer('https://video.mp4', detail);

    expect(board.pause).toHaveBeenCalled();
    expect(board.playing).toBe(false);
    expect(detail.currentTime).toBe(12);
    expect(detail.playing).toBe(true);
  });

  it('waits for the detail player to load before seeking and playing', () => {
    const board = createPlayer();
    registerVideoPlayer('https://video.mp4', board);
    board.play();
    board.currentTime = 7;

    const detail = createPlayer({ status: 'loading' });
    registerVideoPlayer('https://video.mp4', detail);
    expect(detail.play).not.toHaveBeenCalled();

    detail.status = 'readyToPlay';
    detail.emit('statusChange', { status: 'readyToPlay' });
    expect(detail.currentTime).toBe(7);
    expect(detail.playing).toBe(true);
  });

  it('keeps a paused video paused but carries its position', () => {
    const board = createPlayer({ currentTime: 30 });
    registerVideoPlayer('https://video.mp4', board);

    const detail = createPlayer();
    registerVideoPlayer('https://video.mp4', detail);

    expect(detail.currentTime).toBe(30);
    expect(detail.play).not.toHaveBeenCalled();
  });

  it('gives playback back to the board when the detail closes', () => {
    const board = createPlayer();
    registerVideoPlayer('https://video.mp4', board);
    board.play();

    const detail = createPlayer();
    const unregisterDetail = registerVideoPlayer('https://video.mp4', detail);
    detail.currentTime = 40;

    unregisterDetail();

    expect(detail.playing).toBe(false);
    expect(board.currentTime).toBe(40);
    expect(board.playing).toBe(true);
  });

  it('plays only one video at a time', () => {
    const first = createPlayer();
    const second = createPlayer();
    registerVideoPlayer('https://a.mp4', first);
    registerVideoPlayer('https://b.mp4', second);

    first.play();
    second.play();

    expect(first.playing).toBe(false);
    expect(second.playing).toBe(true);
  });

  it('does not touch unrelated videos when a new one mounts', () => {
    const other = createPlayer();
    registerVideoPlayer('https://a.mp4', other);
    other.play();

    const detail = createPlayer();
    registerVideoPlayer('https://b.mp4', detail);

    expect(other.playing).toBe(true);
    expect(detail.play).not.toHaveBeenCalled();
  });
});
