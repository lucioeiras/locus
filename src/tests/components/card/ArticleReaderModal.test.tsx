import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { useImperativeHandle } from 'react';
import { FilePlus } from 'lucide-react-native';
import { Button } from '@/components/Button';
import { useAppTheme } from '@/lib/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArticleReaderModal } from '@/components/card/ArticleReaderModal';
import { ARTICLE_READER_PREFERENCES_KEY } from '@/lib/articleReaderPreferences';
import type { ArticleItem, ArticleReadingBlock } from '@/lib/library/types';
import { Platform } from 'react-native';
import ArticleReaderContent from '@/components/card/ArticleReaderContent.dom';

jest.mock('@/components/card/ArticleReaderContent.dom', () => jest.fn(() => null));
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
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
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
    useImperativeHandle(ref, () => ({ save: saveSelection }), []);
    return <></>;
  });
  const view = await render(
    <ArticleReaderModal
      article={article}
      visible
      onClose={jest.fn()}
      onSaveContent={jest.fn()}
      onSaveSelection={jest.fn()}
    />
  );
  expect(view.queryByLabelText('Save as note')).toBeNull();
  const notify = jest.mocked(ArticleReaderContent).mock.lastCall![0].onSelectionStateChange;
  await act(() => notify({ text: 'Selected passage', saving: false, feedback: null }));
  const button = jest
    .mocked(Button)
    .mock.calls.find(([props]) => props.accessibilityLabel === 'Save as note');
  expect(button?.[0].icon).toEqual(expect.objectContaining({ type: FilePlus }));
  await fireEvent.press(view.getByLabelText('Save as note'));
  expect(saveSelection).toHaveBeenCalledTimes(1);

  await act(() => notify({ text: 'Selected passage', saving: true, feedback: null }));
  expect(view.getByLabelText('Saving…').props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(view.getByLabelText('Saving…'));
  expect(saveSelection).toHaveBeenCalledTimes(1);

  await act(() => notify({ text: '', saving: false, feedback: 'saved' }));
  expect(view.getByText('Note saved')).toBeTruthy();
  expect(view.queryByLabelText('Save as note')).toBeNull();
  await act(() => notify({ text: '', saving: false, feedback: null }));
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
      JSON.stringify({ fontSize: 22, fontFamily: 'sans', lineHeight: 'wide' })
    )
  );
  expect(jest.mocked(ArticleReaderContent).mock.lastCall?.[0].preferences).toEqual({
    fontSize: 22,
    fontFamily: 'sans',
    lineHeight: 'wide',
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
    />
  );

  await view.findByText('Try again');
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(fetchMock).toHaveBeenCalledTimes(1);

  await fireEvent.press(view.getByText('Try again'));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
});
