import { act, render, waitFor } from '@testing-library/react-native';
import { useLayoutEffect } from 'react';
import { useArticleContent } from '@/hooks/useArticleContent';
import ArticleReaderDOM from '@/components/card/ArticleReaderDOM.dom';
import type { ArticleItem } from '@/lib/library/types';

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) =>
    jest.requireActual('react').useEffect(callback, [callback]),
}));
jest.mock('@/components/card/ArticleReaderDOM.dom', () => jest.fn(() => null));
const article = { id: 'a', url: 'https://example.com/article' } as ArticleItem;
const extraction = {
  blocks: [
    { type: 'paragraph' as const, children: [{ type: 'text' as const, text: 'Offline article' }] },
  ],
};
const save = jest.fn(async () => {});
let resource: ReturnType<typeof useArticleContent>;
function Harness({
  item = article,
  onReady,
}: {
  item?: ArticleItem;
  onReady?: (value: ReturnType<typeof useArticleContent>) => void;
}) {
  const content = useArticleContent(item, 'library', save);
  useLayoutEffect(() => {
    resource = content;
    onReady?.(content);
  });
  return content.loader;
}
const originalFetch = globalThis.fetch;
beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, text: async () => '<article>Content</article>' });
});
afterAll(() => {
  globalThis.fetch = originalFetch;
});

it('shares loading and extraction between the summary and reader, saving once', async () => {
  await render(<Harness />);
  let summary!: ReturnType<typeof resource.load>;
  let reader!: ReturnType<typeof resource.load>;
  await act(async () => {
    summary = resource.load(new AbortController().signal);
    reader = resource.load();
  });
  await waitFor(() => expect(ArticleReaderDOM).toHaveBeenCalled());
  const props = jest.mocked(ArticleReaderDOM).mock.calls.at(-1)![0];
  await act(async () => props.onExtracted(extraction));
  expect(await summary).toEqual(extraction);
  expect(await reader).toEqual(extraction);
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
});

it('uses saved reading content without fetching or extracting it again', async () => {
  await render(<Harness item={{ ...article, readingContent: extraction.blocks }} />);
  expect((await resource.load()).blocks).toEqual(extraction.blocks);
  expect(globalThis.fetch).not.toHaveBeenCalled();
  expect(ArticleReaderDOM).not.toHaveBeenCalled();
});

it('shares a library article across detail surfaces and lets one surface close independently', async () => {
  let first!: ReturnType<typeof useArticleContent>;
  let second!: ReturnType<typeof useArticleContent>;
  const one = await render(
    <Harness
      onReady={(value) => {
        first = value;
      }}
    />
  );
  await render(
    <Harness
      onReady={(value) => {
        second = value;
      }}
    />
  );
  let firstResult!: ReturnType<typeof first.load>;
  let secondResult!: ReturnType<typeof second.load>;
  await act(async () => {
    firstResult = first.load();
    secondResult = second.load();
  });
  await waitFor(() => expect(second.loader).not.toBeNull());
  const failure = expect(firstResult).rejects.toThrow();
  await one.unmount();
  await failure;
  await act(async () => second.loader!.props.children.props.onExtracted(extraction));
  expect(await secondResult).toEqual(extraction);
  expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
});

it('reports network failures and allows a later retry', async () => {
  jest.mocked(globalThis.fetch).mockRejectedValueOnce(new Error('Offline'));
  await render(<Harness />);
  await act(async () => {
    await expect(resource.load()).rejects.toThrow('Could not load article');
  });
  const controller = new AbortController();
  let pending!: ReturnType<typeof resource.load>;
  await act(async () => {
    pending = resource.load(controller.signal);
  });
  const failure = expect(pending).rejects.toThrow('Cancelled');
  await act(async () => controller.abort());
  await failure;
  expect(globalThis.fetch).toHaveBeenCalledTimes(2);
});

it('cancels extraction on close and ignores late DOM callbacks', async () => {
  const view = await render(<Harness />);
  let pending!: ReturnType<typeof resource.load>;
  await act(async () => {
    pending = resource.load();
  });
  await waitFor(() => expect(ArticleReaderDOM).toHaveBeenCalled());
  const failure = expect(pending).rejects.toThrow();
  const props = jest.mocked(ArticleReaderDOM).mock.calls.at(-1)![0];
  await view.unmount();
  await failure;
  await props.onExtracted(extraction);
  expect(save).not.toHaveBeenCalled();
});
