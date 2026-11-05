import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ArticleAISummary } from '@/components/card/ArticleAISummary';
import { useLibrary } from '@/hooks/useLibrary';
import { getSummaryBackend, requestArticleSummary } from '@/lib/ai/articleSummary';
import { articleContentId } from '@/lib/library/articleSummary';
import type { ArticleItem } from '@/lib/library/types';

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) =>
    jest.requireActual('react').useEffect(callback, [callback]),
}));
jest.mock('@/hooks/useLibrary', () => ({ useLibrary: jest.fn() }));
jest.mock('@/lib/ai/articleSummary', () => ({
  getSummaryBackend: jest.fn(),
  requestArticleSummary: jest.fn(),
}));
jest.mock('@/lib/ai/tagSettings', () => ({
  getTagAIRevision: () => 0,
  subscribeTagAISettings: () => () => {},
}));
jest.mock('@/lib/ai/localModelManager', () => ({
  localModelManager: { subscribeProgress: () => () => {} },
}));
jest.mock('@/lib/ai/localLlamaEngine', () => ({ localLlamaEngine: { isAvailable: () => false } }));
jest.mock('@/lib/theme', () => ({
  useAppTheme: () => ({ colors: { heading: '#000', secondary: '#333' } }),
}));
jest.mock('@/lib/i18n', () => ({
  useLocalization: () => ({ language: 'en' }),
  translate: (text: string) => text,
}));
jest.mock('@/components/LocalizedText', () => ({
  LocalizedText: ({ children }: { children: string }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{children}</Text>;
  },
}));
jest.mock('@/components/Button', () => ({
  Button: ({ text, onPress }: { text: string; onPress: () => void }) => {
    const { Pressable, Text } = jest.requireActual('react-native');
    return (
      <Pressable onPress={onPress}>
        <Text>{text}</Text>
      </Pressable>
    );
  },
}));

const article: ArticleItem = {
  id: 'article',
  type: 'article',
  version: 1,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  url: 'https://example.com/article',
  title: 'Article',
  thumbnail: '',
  origin: 'example.com',
  readingContent: [{ type: 'paragraph', children: [{ type: 'text', text: 'Article text' }] }],
};
const summary = {
  points: ['One fact', 'Another fact', 'Last fact'],
  contentId: articleContentId('Article text'),
  language: 'en' as const,
};
const update = jest.fn();
const loadContent = jest.fn(async () => ({ blocks: article.readingContent! }));
const props = { article, libraryKey: 'library', loadContent };
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useLibrary).mockReturnValue({
    state: { status: 'ready', result: { items: [article] } },
    updateItem: update,
  } as never);
  jest.mocked(getSummaryBackend).mockResolvedValue({ split: jest.fn(), request: jest.fn() });
  jest.mocked(requestArticleSummary).mockResolvedValue(summary);
});

it('generates on opening, saves using the guarded update and displays persisted points', async () => {
  const view = await render(<ArticleAISummary {...props} />);
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      article.id,
      { aiSummary: summary },
      expect.objectContaining({ article: { url: article.url, contentId: summary.contentId } })
    )
  );
  await view.rerender(<ArticleAISummary {...props} article={{ ...article, aiSummary: summary }} />);
  expect(view.getByText('AI summary')).toBeTruthy();
  expect(view.getByText('One fact')).toBeTruthy();
  expect(requestArticleSummary).toHaveBeenCalledTimes(1);
});

it('keeps cached summaries readable with AI off and makes no request', async () => {
  jest.mocked(getSummaryBackend).mockResolvedValue(null);
  const view = await render(
    <ArticleAISummary {...props} article={{ ...article, aiSummary: summary }} />
  );
  expect(view.getByText('Last fact')).toBeTruthy();
  expect(loadContent).not.toHaveBeenCalled();
  expect(requestArticleSummary).not.toHaveBeenCalled();
});

it('hides the section when no backend is available and there is no cached summary', async () => {
  jest.mocked(getSummaryBackend).mockResolvedValue(null);
  const view = await render(<ArticleAISummary {...props} />);
  await act(async () => {});
  expect(view.queryByTestId('article-ai-summary')).toBeNull();
  expect(loadContent).not.toHaveBeenCalled();
});

it('shows loading, reports failure without looping and allows an explicit retry', async () => {
  let fail!: (error: Error) => void;
  jest.mocked(requestArticleSummary).mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject;
    })
  );
  const view = await render(<ArticleAISummary {...props} />);
  await waitFor(() => expect(view.getByText('Preparing AI summary…')).toBeTruthy());
  await act(async () => fail(new Error('Network')));
  expect(view.getByText('Try again')).toBeTruthy();
  expect(requestArticleSummary).toHaveBeenCalledTimes(1);
  await fireEvent.press(view.getByText('Try again'));
  await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
});

it.each([
  { ...summary, language: 'pt' as const },
  { ...summary, contentId: articleContentId('old text') },
])('regenerates summaries for different content or language: %p', async (aiSummary) => {
  await render(<ArticleAISummary {...props} article={{ ...article, aiSummary }} />);
  await waitFor(() => expect(requestArticleSummary).toHaveBeenCalledTimes(1));
});

it('reports persistence errors and offers a retry', async () => {
  update.mockRejectedValueOnce(new Error('Disk unavailable'));
  const view = await render(<ArticleAISummary {...props} />);
  await waitFor(() => expect(view.getByText('Try again')).toBeTruthy());
  expect(requestArticleSummary).toHaveBeenCalledTimes(1);
});

it('discards results when the details close before completion', async () => {
  let finish!: (result: typeof summary) => void;
  jest.mocked(requestArticleSummary).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const view = await render(<ArticleAISummary {...props} />);
  await waitFor(() => expect(requestArticleSummary).toHaveBeenCalledTimes(1));
  const signal = jest.mocked(requestArticleSummary).mock.calls[0][4];
  await view.unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => finish(summary));
  expect(update).not.toHaveBeenCalled();
});

it('does not persist a result after the article was removed', async () => {
  jest.mocked(useLibrary).mockReturnValue({
    state: { status: 'ready', result: { items: [] } },
    updateItem: update,
  } as never);
  const view = await render(<ArticleAISummary {...props} />);
  await waitFor(() => expect(view.getByText('Try again')).toBeTruthy());
  expect(update).not.toHaveBeenCalled();
});
