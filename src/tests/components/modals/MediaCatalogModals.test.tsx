import { act, fireEvent, render } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { NewMovieModal } from '@/components/modals/NewMovieModal';
import { NewTvShowModal } from '@/components/modals/NewTvShowModal';

const mockSearchMovies = jest.fn();
const mockSearchShows = jest.fn();
const mockMovieDetails = jest.fn();
const mockShowDetails = jest.fn();
const mockSaveMovie = jest.fn();
const mockSaveShow = jest.fn();
const mockGetTags = () => [];
const mockTagSession = {
  generate: jest.fn().mockResolvedValue([]),
  status: 'idle',
  rememberRemovedTag: jest.fn(),
  filterRemoved: (tags: string[]) => tags,
  cancel: jest.fn(),
};

// The related cards picker in add forms reads library state and search.
const mockRelatedCardsLibrary = {
  state: { status: 'loading' as const },
  searchItems: () => [],
  setRelatedItems: () => Promise.resolve(),
};
jest.mock('@/hooks/useLibrary', () => {
  const hooks = {
    useLibrary: () => ({
      ...mockRelatedCardsLibrary,
      addMovieItem: mockSaveMovie,
      addTvShowItem: mockSaveShow,
      getTags: mockGetTags,
    }),
  };
  return { ...hooks, useLibraryData: hooks.useLibrary, useLibrarySearchActions: hooks.useLibrary };
});
jest.mock('@/lib/ai/useAutoTagSession', () => ({
  useAutoTagSession: () => mockTagSession,
}));
jest.mock('@/lib/tags/autoTags', () => ({ generateAutoTags: () => [] }));
jest.mock('@/components/TagsBox', () => ({ TagsBox: () => null }));
jest.mock('@/lib/movies/tmdb', () => ({
  getBackdropUrl: (path: string) => (path ? `backdrop:${path}` : ''),
  getPosterUrl: (path: string) => (path ? `poster:${path}` : ''),
  getReleaseYear: (date: string) => date?.slice(0, 4) ?? '',
  getTmdbKeyInfo: jest.fn().mockResolvedValue({ source: 'none' }),
  searchTmdbMovies: (...args: unknown[]) => mockSearchMovies(...args),
  searchTmdbTvShows: (...args: unknown[]) => mockSearchShows(...args),
  getTmdbMovieDetails: (...args: unknown[]) => mockMovieDetails(...args),
  getTmdbTvShowDetails: (...args: unknown[]) => mockShowDetails(...args),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const result = (id: number, title: string) => ({
  id,
  title,
  name: title,
  release_date: '2020-01-01',
  first_air_date: '2020-01-01',
  poster_path: null,
});

const details = {
  ...result(1, 'Selected title'),
  overview: 'Saved overview',
  genres: [],
  seasons: [],
  credits: { crew: [], cast: [] },
};

describe.each([
  {
    name: 'movies',
    Modal: NewMovieModal,
    search: mockSearchMovies,
    load: mockMovieDetails,
    save: mockSaveMovie,
    input: 'Search movies',
    action: 'Save movie',
  },
  {
    name: 'TV shows',
    Modal: NewTvShowModal,
    search: mockSearchShows,
    load: mockShowDetails,
    save: mockSaveShow,
    input: 'Search TV shows',
    action: 'Save TV show',
  },
])('$name catalog', ({ Modal, search, load, save, input, action }) => {
  beforeEach(() => {
    jest.useFakeTimers();
    search.mockReset();
    load.mockReset();
    save.mockReset();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  async function debounce() {
    await act(async () => {
      jest.advanceTimersByTime(350);
    });
  }

  it('keeps the latest results when an older response arrives last', async () => {
    const older = deferred<ReturnType<typeof result>[]>();
    const newer = deferred<ReturnType<typeof result>[]>();
    search.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const view = await render(<Modal visible embedded onClose={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText(input), 'old');
    await debounce();
    await fireEvent.changeText(view.getByLabelText(input), 'new');
    await debounce();
    await act(async () => {
      newer.resolve([result(2, 'New result')]);
    });
    await act(async () => {
      older.resolve([result(1, 'Old result')]);
    });
    expect(view.getByText('New result')).toBeTruthy();
    expect(view.queryByText('Old result')).toBeNull();
  });

  it('shows network failure separately from empty results and retries the same query', async () => {
    search
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce([result(1, 'Recovered result')]);
    const view = await render(<Modal visible embedded onClose={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText(input), 'same query');
    await debounce();
    expect(
      view.getByText('Could not reach the catalog. Check your connection and try again.')
    ).toBeTruthy();
    expect(view.getByLabelText(input).props.value).toBe('same query');
    await fireEvent.press(view.getByLabelText('Try again'));
    await debounce();
    expect(view.getByText('Recovered result')).toBeTruthy();
  });

  it('ignores an old failure while a newer search is still loading', async () => {
    const older = deferred<ReturnType<typeof result>[]>();
    const newer = deferred<ReturnType<typeof result>[]>();
    search.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const view = await render(<Modal visible embedded onClose={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText(input), 'old');
    await debounce();
    await fireEvent.changeText(view.getByLabelText(input), 'new');
    await debounce();
    await act(async () => {
      older.reject(new Error('Old network failure'));
    });
    // The clear button is replaced by the spinner while the current request is pending.
    expect(view.queryByLabelText('Clear search')).toBeNull();
    await act(async () => {
      newer.resolve([result(2, 'New result')]);
    });
    expect(view.getByText('New result')).toBeTruthy();
  });

  it('invalidates an in-flight search when the query is cleared', async () => {
    const pending = deferred<ReturnType<typeof result>[]>();
    search.mockReturnValue(pending.promise);
    const view = await render(<Modal visible embedded onClose={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText(input), 'query');
    await debounce();
    await fireEvent.changeText(view.getByLabelText(input), '');
    await act(async () => {
      pending.resolve([result(1, 'Late result')]);
    });
    expect(view.queryByText('Late result')).toBeNull();
    expect(view.getByLabelText(input).props.value).toBe('');
  });

  it('clears completed search results without scheduling another request', async () => {
    search.mockResolvedValue([]);
    const view = await render(<Modal visible embedded onClose={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText(input), 'first');
    await debounce();
    await fireEvent.press(view.getByLabelText('Clear search'));
    await debounce();
    expect(search).toHaveBeenCalledTimes(1);
    expect(view.getByLabelText(input).props.value).toBe('');
  });

  it('cancels the debounce when closed or unmounted', async () => {
    const onClose = jest.fn();
    const view = await render(<Modal visible embedded onClose={onClose} />);
    await fireEvent.changeText(view.getByLabelText(input), 'query');
    await fireEvent.press(view.getByLabelText('Close'));
    await debounce();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(search).not.toHaveBeenCalled();
    await fireEvent.changeText(view.getByLabelText(input), 'another');
    await view.unmount();
    await debounce();
    expect(search).not.toHaveBeenCalled();
  });

  it('ignores a search response from a previous presentation', async () => {
    const pending = deferred<ReturnType<typeof result>[]>();
    search.mockReturnValue(pending.promise);
    const onClose = jest.fn();
    const view = await render(<Modal visible embedded onClose={onClose} />);
    await fireEvent.changeText(view.getByLabelText(input), 'query');
    await debounce();
    await view.rerender(<Modal visible={false} embedded onClose={onClose} />);
    await view.rerender(<Modal visible embedded onClose={onClose} />);
    await act(async () => {
      pending.resolve([result(1, 'Late result')]);
    });
    expect(view.queryByText('Late result')).toBeNull();
  });

  it('ignores details that arrive after closing the form', async () => {
    search.mockResolvedValue([result(1, 'Search result')]);
    const pending = deferred<typeof details>();
    load.mockReturnValue(pending.promise);
    const view = await render(<Modal visible embedded onClose={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText(input), 'query');
    await debounce();
    // fireEvent resolves with the press handler's result, which waits for the pending details,
    // so let only its act() scope finish before closing the form.
    let selecting!: Promise<unknown>;
    await act(async () => {
      selecting = fireEvent.press(view.getByText('Search result'));
    });
    await fireEvent.press(view.getByLabelText('Close'));
    await act(async () => {
      pending.resolve(details);
    });
    await selecting;
    expect(view.queryByText('Selected title')).toBeNull();
    expect(view.getByLabelText(action).props.accessibilityState.disabled).toBe(true);
  });

  it('saves already loaded details without another network request and closes', async () => {
    search.mockResolvedValue([result(1, 'Search result')]);
    load.mockResolvedValueOnce(details).mockRejectedValue(new Error('Offline'));
    const saved = { id: 'saved' };
    save.mockResolvedValue(saved);
    const onClose = jest.fn();
    const onSaved = jest.fn();
    const view = await render(<Modal visible embedded onClose={onClose} onSaved={onSaved} />);
    await fireEvent.changeText(view.getByLabelText(input), 'query');
    await debounce();
    await fireEvent.press(view.getByText('Search result'));
    await fireEvent.press(view.getByLabelText(action));
    expect(load).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ tmdbId: 1, title: 'Selected title', overview: 'Saved overview' }),
      expect.any(Object)
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledWith(saved);
  });

  it('preserves the selection and permits retry after a storage failure', async () => {
    search.mockResolvedValue([result(1, 'Search result')]);
    load.mockResolvedValue(details);
    save
      .mockRejectedValueOnce(new Error('Storage unavailable'))
      .mockResolvedValueOnce({ id: 'saved' });
    const onClose = jest.fn();
    const view = await render(<Modal visible embedded onClose={onClose} />);
    await fireEvent.changeText(view.getByLabelText(input), 'query');
    await debounce();
    await fireEvent.press(view.getByText('Search result'));
    await fireEvent.press(view.getByLabelText(action));
    expect(onClose).not.toHaveBeenCalled();
    expect(view.getByText('Selected title')).toBeTruthy();
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'Storage unavailable');
    await fireEvent.press(view.getByLabelText(action));
    expect(save).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
