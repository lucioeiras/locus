import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { useImperativeHandle } from 'react';
import { FilePlus } from '@keyline-icons/react-native/icons/file-plus';
import { Button } from '@/components/Button';
import { useAppTheme } from '@/lib/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArticleReaderModal } from '@/components/card/ArticleReaderModal';
import { ARTICLE_READER_PREFERENCES_KEY } from '@/lib/articleReaderPreferences';
import { readerPlainText } from '@/lib/articleHighlights';
import { parseArticleMarkdown, serializeArticleMarkdown } from '@/lib/library/articleMarkdown';
import type { ArticleItem, ArticleReadingBlock } from '@/lib/library/types';
import { Platform } from 'react-native';
import ArticleReaderContent from '@/components/card/ArticleReaderContent.dom';
import { ProgressiveBlur } from '@/components/effects/ProgressiveBlur';

jest.mock('@/components/card/ArticleReaderContent.dom', () => jest.fn(() => null));
jest.mock('@/components/effects/ProgressiveBlur', () => ({ ProgressiveBlur: jest.fn(() => null) }));
jest.mock('@/components/Button', () => ({
  Button: jest.fn((props) => {
    const { Button: ActualButton } = jest.requireActual('@/components/Button');
    return <ActualButton {...props} />;
  }),
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-image', () => ({ Image: () => null }));
let mockInsetsTop = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: mockInsetsTop, bottom: 0 }),
}));
jest.mock('@/lib/theme', () => ({
  ThemeScope: ({ children }: { children: React.ReactNode }) => children,
  useAppTheme: jest.fn(() => ({
    colors: jest.requireActual('@/lib/theme/palette').palettes.light,
  })),
}));

const article = {
  title: 'An article',
  url: 'https://example.com/article',
  origin: 'example.com',
  readingContentVersion: 5,
  readingContent: [{ type: 'paragraph', children: [{ type: 'text', text: 'Readable text' }] }],
} as never;

beforeEach(async () => {
  mockInsetsTop = 0;
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(ArticleReaderContent).mockReset();
  jest.mocked(Button).mockClear();
  await AsyncStorage.clear();
});
afterEach(() => jest.restoreAllMocks());

it('covers the initializing document with the dark canvas until the reader is ready', async () => {
  const theme = useAppTheme();
  const colors = jest.requireActual('@/lib/theme/palette').palettes.dark;
  jest.mocked(useAppTheme).mockReturnValue({ ...theme, colors, isDark: true });
  try {
    const props = {
      article,
      onClose: jest.fn(),
      onSaveContent: jest.fn(),
      onSaveSelection: jest.fn(),
      onSaveHighlights: jest.fn(),
    };
    const view = await render(<ArticleReaderModal {...props} visible />);
    expect(view.getByTestId('article-reader-loading').props.style).toEqual(
      expect.objectContaining({ backgroundColor: colors.gray2 })
    );
    const readerProps = jest.mocked(ArticleReaderContent).mock.lastCall![0];
    expect(readerProps.dom?.containerStyle).toEqual(
      expect.objectContaining({ backgroundColor: colors.gray2 })
    );
    expect(readerProps.dom?.style).toEqual(
      expect.objectContaining({ backgroundColor: colors.gray2 })
    );
    await act(() => readerProps.onReady());
    expect(view.queryByTestId('article-reader-loading')).toBeNull();

    await view.rerender(<ArticleReaderModal {...props} visible={false} />);
    await view.rerender(<ArticleReaderModal {...props} visible />);
    expect(view.getByTestId('article-reader-loading')).toBeTruthy();
    await act(() => jest.mocked(ArticleReaderContent).mock.lastCall![0].onReady());
    expect(view.queryByTestId('article-reader-loading')).toBeNull();
  } finally {
    jest.mocked(useAppTheme).mockReturnValue(theme);
  }
});

it('uses the shared Button with an icon and forwards the press to the reader selection', async () => {
  const saveSelection = jest.fn();
  jest.mocked(ArticleReaderContent).mockImplementation(function ReaderContentMock({ ref }) {
    useImperativeHandle(ref, () => ({ save: saveSelection, highlight: jest.fn() }), []);
    return <></>;
  });
  const view = await render(
    <ArticleReaderModal
      article={article}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
      onSaveHighlights={jest.fn()}
    />
  );
  expect(view.queryByLabelText('Save as note')).toBeNull();
  const notify = jest.mocked(ArticleReaderContent).mock.lastCall![0].onSelectionStateChange;
  await act(() =>
    notify({ text: 'Selected passage', saving: false, feedback: null, highlightId: null })
  );
  const button = jest
    .mocked(Button)
    .mock.calls.find(([props]) => props.accessibilityLabel === 'Save as note');
  expect(button?.[0].icon).toEqual(expect.objectContaining({ type: FilePlus }));
  await fireEvent.press(view.getByLabelText('Save as note'));
  expect(saveSelection).toHaveBeenCalledTimes(1);

  await act(() =>
    notify({ text: 'Selected passage', saving: true, feedback: null, highlightId: null })
  );
  expect(view.getByLabelText('Saving…').props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(view.getByLabelText('Saving…'));
  expect(saveSelection).toHaveBeenCalledTimes(1);

  await act(() => notify({ text: '', saving: false, feedback: 'saved', highlightId: null }));
  expect(view.getByText('Note saved')).toBeTruthy();
  expect(view.queryByLabelText('Save as note')).toBeNull();
  await act(() => notify({ text: '', saving: false, feedback: null, highlightId: null }));
  expect(view.queryByText('Note saved')).toBeNull();
});

it('forwards the selected passage to persistence without closing the reader', async () => {
  const onSaveSelection = jest.fn<Promise<void>, [string]>(async () => {});
  const onClose = jest.fn();
  await render(
    <ArticleReaderModal
      article={article}
      visible
      onClose={onClose}
      onSaveContent={jest.fn()}
      onSaveSelection={onSaveSelection}
      onSaveHighlights={jest.fn()}
    />
  );
  await jest.mocked(ArticleReaderContent).mock.lastCall![0].onSaveSelection('Selected\npassage');
  expect(onSaveSelection).toHaveBeenCalledWith('Selected\npassage');
  expect(onClose).not.toHaveBeenCalled();
});

it('shows the extraction state while uncached content is loading', async () => {
  jest.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}));
  const view = await render(
    <ArticleReaderModal
      article={{ ...(article as ArticleItem), readingContent: [] }}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
      onSaveHighlights={jest.fn()}
    />
  );
  expect(await view.findByText('Extracting article…')).toBeTruthy();
  expect(ArticleReaderContent).not.toHaveBeenCalled();
});

it.each(['ios', 'android', 'web'] as const)(
  'uses one DOM document on %s for selecting ranges across paragraphs',
  async (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    const readingContent: ArticleReadingBlock[] = [
      { type: 'paragraph', children: [{ type: 'text', text: 'First paragraph' }] },
      { type: 'paragraph', children: [{ type: 'text', text: 'Second paragraph' }] },
    ];
    const view = await render(
      <ArticleReaderModal
        article={{ ...(article as ArticleItem), readingContent }}
        visible
        onClose={jest.fn()}
        onSaveContent={jest.fn()}
        onSaveSelection={jest.fn()}
        onSaveHighlights={jest.fn()}
      />
    );

    expect(view.queryByText('First paragraph')).toBeNull();
    expect(jest.mocked(ArticleReaderContent).mock.lastCall?.[0]).toEqual(
      expect.objectContaining({
        title: 'An article',
        metadata: 'example.com',
        blocks: readingContent,
      })
    );

    await fireEvent.press(view.getByLabelText('Reading appearance settings'));
    await fireEvent.press(view.getByLabelText('Increase font size'));
    expect(jest.mocked(ArticleReaderContent).mock.lastCall?.[0].preferences.fontSize).toBe(22);
  }
);

it('keeps the retry interface available on iOS when no content can be loaded', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network unavailable'));
  const view = await render(
    <ArticleReaderModal
      article={{ ...(article as ArticleItem), readingContent: [] }}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
      onSaveHighlights={jest.fn()}
    />
  );

  expect(await view.findByText('Try again')).toBeTruthy();
  expect(ArticleReaderContent).not.toHaveBeenCalled();
});

it('opens accessible typography controls and applies persistent selections', async () => {
  const view = await render(
    <ArticleReaderModal
      article={article}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
      onSaveHighlights={jest.fn()}
    />
  );
  await fireEvent.press(view.getByLabelText('Reading appearance settings'));
  expect(view.getByText('Reading appearance')).toBeTruthy();

  await fireEvent.press(view.getByLabelText('Increase font size'));
  await fireEvent.press(view.getByText('Sans serif'));
  await fireEvent.press(view.getByText('Wide'));

  await waitFor(() =>
    expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(
      ARTICLE_READER_PREFERENCES_KEY,
      JSON.stringify({
        fontSize: 22,
        fontFamily: 'sans',
        lineHeight: 'wide',
        highlightColor: 'yellow',
      })
    )
  );
  expect(jest.mocked(ArticleReaderContent).mock.lastCall?.[0].preferences).toEqual({
    fontSize: 22,
    fontFamily: 'sans',
    lineHeight: 'wide',
    highlightColor: 'yellow',
  });
});

it('does not retry a failed article fetch until the user asks', async () => {
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockRejectedValue(new Error('network unavailable'));
  const uncachedArticle = {
    title: 'An article',
    url: 'https://example.com/article',
    origin: 'example.com',
    readingContentVersion: 4,
    readingContent: [],
  } as never;

  const view = await render(
    <ArticleReaderModal
      article={uncachedArticle}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
      onSaveHighlights={jest.fn()}
    />
  );

  await view.findByText('Try again');
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(fetchMock).toHaveBeenCalledTimes(1);

  await fireEvent.press(view.getByText('Try again'));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
});

describe('highlights', () => {
  const highlightArticle = {
    ...(article as ArticleItem),
    readingContent: [
      { type: 'paragraph', children: [{ type: 'text', text: 'Readable text here' }] },
    ] as ArticleReadingBlock[],
    readingHighlights: [
      { id: 'h1', color: 'blue', start: 0, end: 8, text: 'Readable', createdAt: '' },
      { id: 'gone', color: 'pink', start: 40, end: 44, text: 'lost', createdAt: '' },
    ],
  } as ArticleItem;
  let highlight: jest.Mock;

  async function renderReader(onSaveHighlights = jest.fn(async () => {})) {
    highlight = jest.fn();
    jest.mocked(ArticleReaderContent).mockImplementation(function ReaderContentMock({ ref }) {
      useImperativeHandle(ref, () => ({ save: jest.fn(), highlight }), []);
      return <></>;
    });
    const view = await render(
      <ArticleReaderModal
        article={highlightArticle}
        visible
        onClose={jest.fn()}
        onSaveContent={jest.fn()}
        onSaveSelection={jest.fn()}
        onSaveHighlights={onSaveHighlights}
      />
    );
    const reader = () => jest.mocked(ArticleReaderContent).mock.lastCall![0];
    return { view, reader, onSaveHighlights };
  }

  it('passes only anchored highlights to the reader', async () => {
    const { reader } = await renderReader();
    expect(reader().highlights.map((entry) => entry.id)).toEqual(['h1']);
    expect(reader().isDark).toBeFalsy();
  });

  it('offers Highlight next to Save as note and paints with the chosen color', async () => {
    const { view, reader, onSaveHighlights } = await renderReader();
    await act(() =>
      reader().onSelectionStateChange({
        text: 'text',
        saving: false,
        feedback: null,
        highlightId: null,
      })
    );
    expect(view.getByLabelText('Save as note')).toBeTruthy();
    expect(view.queryByLabelText('Pink')).toBeNull();
    await fireEvent.press(view.getByLabelText('Highlight'));
    expect(view.getByLabelText('Yellow').props.accessibilityState.selected).toBe(true);
    expect(view.queryByLabelText('Remove highlight')).toBeNull();
    await fireEvent.press(view.getByLabelText('Pink'));
    expect(highlight).toHaveBeenCalledWith('pink');

    await act(() => reader().onCreateHighlight({ start: 9, end: 13, text: 'text', color: 'pink' }));
    const saved = (
      onSaveHighlights.mock.lastCall as unknown as [{ id: string; color: string }[]]
    )[0];
    expect(saved.map((entry) => entry.color)).toEqual(['blue', 'pink', 'pink']);
    expect(saved.map((entry) => entry.id)).toEqual(expect.arrayContaining(['h1', 'gone']));
    expect(reader().highlights.map((entry) => entry.color)).toEqual(['blue', 'pink']);
    expect(JSON.parse((await AsyncStorage.getItem(ARTICLE_READER_PREFERENCES_KEY))!)).toEqual(
      expect.objectContaining({ highlightColor: 'pink' })
    );
  });

  it('shows the current color and Remove when a highlight is selected', async () => {
    const { view, reader, onSaveHighlights } = await renderReader();
    await act(() =>
      reader().onSelectionStateChange({
        text: 'Readable',
        saving: false,
        feedback: null,
        highlightId: 'h1',
      })
    );
    expect(view.getByLabelText('Save as note')).toBeTruthy();
    expect(view.getByLabelText('Blue').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(view.getByLabelText('Remove highlight'));
    expect(onSaveHighlights).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'gone' })]);
    expect(reader().highlights).toEqual([]);
    expect(view.queryByLabelText('Remove highlight')).toBeNull();
  });

  it('rolls back and reports when saving highlights fails', async () => {
    const { view, reader } = await renderReader(
      jest.fn(async () => {
        throw new Error('disk');
      })
    );
    await act(() =>
      reader().onCreateHighlight({ start: 9, end: 13, text: 'text', color: 'green' })
    );
    await waitFor(() =>
      expect(view.getByText('Could not save highlight. Please try again.')).toBeTruthy()
    );
    expect(reader().highlights.map((entry) => entry.id)).toEqual(['h1']);
  });
});

it('shows fresh extractions with the text they will have after reopening', async () => {
  const loadContent = jest.fn(async () => ({
    blocks: [
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'Line one\n      line two' }],
      },
    ] as ArticleReadingBlock[],
  }));
  await render(
    <ArticleReaderModal
      article={{ ...(article as ArticleItem), readingContent: [] }}
      loadContent={loadContent as never}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
      onSaveHighlights={jest.fn()}
    />
  );
  await waitFor(() => expect(ArticleReaderContent).toHaveBeenCalled());
  const { blocks } = jest.mocked(ArticleReaderContent).mock.lastCall![0];
  const reopened = parseArticleMarkdown(
    serializeArticleMarkdown(loadContent.mock.calls.length ? (await loadContent()).blocks : [])
  );
  expect(readerPlainText(blocks)).toBe(readerPlainText(reopened));
  expect(readerPlainText(blocks)).not.toContain('\n');
});

function hasStyle(node: unknown, key: string, value: number): boolean {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some((child) => hasStyle(child, key, value));
  const { props, children } = node as {
    props?: { style?: unknown; contentContainerStyle?: unknown };
    children?: unknown;
  };
  const styles = [props?.style, props?.contentContainerStyle].flat(Infinity) as (
    { [k: string]: unknown } | undefined
  )[];
  return styles.some((style) => style?.[key] === value) || hasStyle(children, key, value);
}

it('lets the reader scroll under the status bar and starts the text below it', async () => {
  mockInsetsTop = 47;
  const view = await render(
    <ArticleReaderModal
      article={article}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
      onSaveHighlights={jest.fn()}
    />
  );
  expect(jest.mocked(ArticleReaderContent).mock.lastCall![0].topPadding).toBe(99);
  expect(hasStyle(view.toJSON(), 'paddingTop', 47)).toBe(false);
});

it('keeps the loading state below the status bar', async () => {
  mockInsetsTop = 47;
  jest.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}));
  const view = await render(
    <ArticleReaderModal
      article={{ ...(article as ArticleItem), readingContent: [] }}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
      onSaveHighlights={jest.fn()}
    />
  );
  await view.findByText('Extracting article…');
  expect(hasStyle(view.toJSON(), 'paddingTop', 129)).toBe(true);
});

describe('header and footer actions', () => {
  const props = {
    article,
    visible: true,
    onSaveContent: jest.fn(),
    onSaveSelection: jest.fn(),
    onSaveHighlights: jest.fn(),
  };
  const select = (text = 'Selected passage') =>
    act(() =>
      jest.mocked(ArticleReaderContent).mock.lastCall![0].onSelectionStateChange({
        text,
        saving: false,
        feedback: null,
        highlightId: null,
      })
    );

  beforeEach(() => jest.mocked(ProgressiveBlur).mockClear());

  it('has a back button on the left that closes the reader, with a title and settings on the right', async () => {
    const onClose = jest.fn();
    const view = await render(<ArticleReaderModal {...props} onClose={onClose} />);
    expect(view.queryByLabelText('Close reader')).toBeNull();
    await fireEvent.press(view.getByLabelText('Back to card'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(view.getByText('Reading mode')).toBeTruthy();
    const calls = jest.mocked(Button).mock.calls.map(([buttonProps]) => buttonProps);
    const back = calls.find((entry) => entry.accessibilityLabel === 'Back to card')!;
    const settings = calls.find(
      (entry) => entry.accessibilityLabel === 'Reading appearance settings'
    )!;
    expect(back.size).toBe('small');
    expect(settings.size).toBe(back.size);
  });

  it('opens the appearance panel from the header, below it', async () => {
    mockInsetsTop = 47;
    const view = await render(<ArticleReaderModal {...props} onClose={jest.fn()} />);
    await fireEvent.press(view.getByLabelText('Reading appearance settings'));
    const panel = view.getByLabelText('Reading appearance');
    const style = [panel.props.style].flat(Infinity).find((entry) => entry && 'top' in entry);
    expect(style.top).toBeGreaterThanOrEqual(47 + 52);
    expect(style.bottom).toBeUndefined();
  });

  it('always blurs the top edge but the bottom only while the footer has something to show', async () => {
    const view = await render(<ArticleReaderModal {...props} onClose={jest.fn()} />);
    const latest = () => {
      const calls = jest.mocked(ProgressiveBlur).mock.calls;
      const lastTop = calls.map(([blur]) => blur.edge).lastIndexOf('top');
      return calls.slice(lastTop).map(([blur]) => blur.edge);
    };
    expect(latest()).toEqual(['top']);
    jest.mocked(ProgressiveBlur).mockClear();
    await select();
    expect(latest()).toEqual(['top', 'bottom']);
    jest.mocked(ProgressiveBlur).mockClear();
    await act(() =>
      jest.mocked(ArticleReaderContent).mock.lastCall![0].onSelectionStateChange({
        text: '',
        saving: false,
        feedback: null,
        highlightId: null,
      })
    );
    expect(latest()).toEqual(['top']);
    expect(view.queryByTestId('reader-footer-actions')).toBeNull();
  });

  it('shows larger Save as note and Highlight buttons only while text is selected', async () => {
    const view = await render(<ArticleReaderModal {...props} onClose={jest.fn()} />);
    expect(view.queryByLabelText('Highlight')).toBeNull();
    await select();
    const calls = jest.mocked(Button).mock.calls.map(([buttonProps]) => buttonProps);
    for (const label of ['Save as note', 'Highlight']) {
      const button = calls.filter((entry) => entry.accessibilityLabel === label).at(-1)!;
      expect(button.size).toBe('medium');
    }
  });

  it('centers the footer actions', async () => {
    const view = await render(<ArticleReaderModal {...props} onClose={jest.fn()} />);
    await select();
    const footer = view.getByTestId('reader-footer-actions');
    const style = Object.assign({}, ...[footer.props.style].flat(Infinity));
    expect(style).toEqual(expect.objectContaining({ left: 0, right: 0, alignItems: 'center' }));
  });
});
