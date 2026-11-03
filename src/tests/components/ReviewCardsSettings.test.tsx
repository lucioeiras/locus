import { router } from 'expo-router';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ReviewCardsSettings } from '@/components/ReviewCardsSettings';
import { reviewCards } from '@/lib/ai/reviewCards';
import type { CardReviewResult } from '@/lib/ai/reviewCards';

const mockItems = [{ id: 'one', type: 'note', title: 'Saved note', text: 'Content' }];
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/hooks/useLibrary', () => {
  const hooks = {
    useLibrary: () => ({
      source: { kind: 'local' },
      state: { status: 'ready', result: { items: mockItems } },
      getTags: () => [],
      updateItems: jest.fn(),
    }),
  };
  return { ...hooks, useLibraryData: hooks.useLibrary, useLibrarySearchActions: hooks.useLibrary };
});
jest.mock('@/lib/library/storage', () => ({ getSourceId: () => 'local' }));
jest.mock('@/lib/ai/reviewCards', () => ({ reviewCards: jest.fn() }));
jest.mock('@/lib/ai/tagSettings', () => ({
  loadTagAISettings: async () => ({ mode: 'external', provider: 'openai', model: 'test-model' }),
  subscribeTagAISettings: () => () => {},
}));
const mockReviewCards = jest.mocked(reviewCards);
it('shows the quota countdown while keeping cancellation available', async () => {
  mockReviewCards.mockImplementation(async (options) => {
    options.onProgress({ total: 1, completed: 0, updated: 0, skipped: 0, failed: 0 });
    options.onWait?.({ reason: 'rate-limit', seconds: 60 });
    return new Promise((resolve) => {
      options.signal.addEventListener('abort', () =>
        resolve({
          total: 1,
          completed: 0,
          updated: 0,
          skipped: 0,
          failed: 0,
          cancelled: true,
          remainingItemIds: ['one'],
        })
      );
    });
  });
  const screen = await render(<ReviewCardsSettings mode="external" localReady={false} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Review 1 card' }));
  await waitFor(() =>
    expect(screen.getByText('Temporary request limit. Retrying this card in 60s.')).toBeTruthy()
  );
  expect(mockReviewCards.mock.calls[0][0].provider).toBe('openai');
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel review' }));
  await waitFor(() =>
    expect(screen.queryByText('Temporary request limit. Retrying this card in 60s.')).toBeNull()
  );
});
beforeEach(() => {
  jest.clearAllMocks();
  mockItems.splice(0, mockItems.length, {
    id: 'one',
    type: 'note',
    title: 'Saved note',
    text: 'Content',
  });
  mockReviewCards.mockResolvedValue({
    total: 1,
    completed: 1,
    updated: 1,
    skipped: 0,
    failed: 0,
    cancelled: false,
  });
});
it('hides the section when AI is off', async () => {
  const view = await render(<ReviewCardsSettings mode="off" localReady={false} />);
  expect(view.queryByText('Review library tags')).toBeNull();
});
it('requires a local model before running local review', async () => {
  const view = await render(<ReviewCardsSettings mode="local" localReady={false} />);
  expect(view.getByLabelText('Review 1 card')).toBeDisabled();
  expect(view.getByText('Download the local AI model above before reviewing cards.')).toBeTruthy();
});
it('starts only after pressing the button and displays the result', async () => {
  const view = await render(<ReviewCardsSettings mode="external" localReady={false} />);
  expect(reviewCards).not.toHaveBeenCalled();
  expect(view.queryByText('1 cards in this space')).toBeNull();
  await fireEvent.press(view.getByLabelText('Review 1 card'));
  await waitFor(() => expect(reviewCards).toHaveBeenCalledTimes(1));
  expect(mockReviewCards.mock.calls[0][0]).toMatchObject({
    items: mockItems,
    analyzeImages: true,
  });
  await waitFor(() =>
    expect(view.getByText('1 updated · 0 unchanged or skipped · 0 failed')).toBeTruthy()
  );
});
it('cancels the in-flight review from the settings section', async () => {
  let finish!: (result: CardReviewResult) => void;
  mockReviewCards.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const view = await render(<ReviewCardsSettings mode="external" localReady={false} />);
  await fireEvent.press(view.getByLabelText('Review 1 card'));
  await waitFor(() => expect(reviewCards).toHaveBeenCalledTimes(1));
  const signal = mockReviewCards.mock.calls[0][0].signal;
  expect(view.queryByLabelText('Review 1 card')).toBeNull();
  expect(view.getByLabelText('Cancel review')).toBeEnabled();
  await fireEvent.press(view.getByLabelText('Cancel review'));
  expect(signal.aborted).toBe(true);
  await act(() => {
    finish({
      total: 1,
      completed: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
      cancelled: true,
      failedItemIds: [],
      remainingItemIds: ['one'],
    });
  });
  expect(view.getByText('Review cancelled. Completed changes were kept.')).toBeTruthy();
  expect(view.queryByLabelText('Cancel review')).toBeNull();
  expect(view.getByLabelText('Review 1 remaining card')).toBeEnabled();
});

it('shows the card, cause, action and safe provider diagnostics instead of a generic failure', async () => {
  mockReviewCards.mockResolvedValue({
    total: 1,
    completed: 1,
    updated: 0,
    skipped: 0,
    failed: 1,
    cancelled: false,
    error: 'billing',
    failures: [
      {
        itemId: 'one',
        title: 'Saved note',
        position: 1,
        code: 'billing',
        httpStatus: 429,
        providerCode: 'insufficient_quota',
      },
    ],
  });
  const view = await render(<ReviewCardsSettings mode="external" localReady={false} />);
  await fireEvent.press(view.getByLabelText('Review 1 card'));
  await waitFor(() => expect(view.getByText('Card 1: Saved note')).toBeTruthy());
  expect(
    view.getByText(
      'The provider reported a billing or credit limit. Check API credits and billing in your provider account.'
    )
  ).toBeTruthy();
  expect(view.getByText('HTTP 429 · insufficient_quota')).toBeTruthy();
  expect(view.queryByText('AI used: OpenAI · test-model')).toBeNull();
  expect(view.queryByText('Failed cards keep their existing tags.')).toBeNull();
  await fireEvent.press(view.getByRole('link', { name: 'Open failed card 1' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/card/[id]', params: { id: 'one' } });
});

it('retries only failed cards and never resubmits successful ones', async () => {
  mockItems.push(
    { id: 'two', type: 'note', title: 'Failed note', text: 'Content' },
    { id: 'three', type: 'note', title: 'Other successful note', text: 'Content' }
  );
  mockReviewCards.mockResolvedValueOnce({
    total: 3,
    completed: 3,
    updated: 2,
    skipped: 0,
    failed: 1,
    cancelled: false,
    failedItemIds: ['two'],
    remainingItemIds: [],
  });
  const view = await render(<ReviewCardsSettings mode="external" localReady={false} />);
  await fireEvent.press(view.getByLabelText('Review 3 cards'));
  await waitFor(() => expect(view.getByLabelText('Retry 1 failed card')).toBeEnabled());
  expect(view.queryByLabelText('Review 3 cards')).toBeNull();
  await fireEvent.press(view.getByLabelText('Retry 1 failed card'));
  await waitFor(() => expect(mockReviewCards).toHaveBeenCalledTimes(2));
  expect(mockReviewCards.mock.calls[1][0].items.map((item) => item.id)).toEqual(['two']);
});
it('retains every failed ID beyond the visible diagnostic limit', async () => {
  const failed = Array.from({ length: 7 }, (_, index) => ({
    id: `failed-${index}`,
    type: 'note',
    title: 'Failed note',
    text: 'Content',
  }));
  mockItems.push(...failed);
  mockReviewCards.mockResolvedValueOnce({
    total: 8,
    completed: 8,
    updated: 1,
    skipped: 0,
    failed: 7,
    cancelled: false,
    failedItemIds: failed.map((item) => item.id),
    remainingItemIds: [],
  });
  const view = await render(<ReviewCardsSettings mode="external" localReady={false} />);
  await fireEvent.press(view.getByLabelText('Review 8 cards'));
  await waitFor(() => expect(view.getByLabelText('Retry 7 failed cards')).toBeEnabled());
  await fireEvent.press(view.getByLabelText('Retry 7 failed cards'));
  await waitFor(() => expect(mockReviewCards).toHaveBeenCalledTimes(2));
  expect(mockReviewCards.mock.calls[1][0].items.map((item) => item.id)).toEqual(
    failed.map((item) => item.id)
  );
});
it('reviews unprocessed cards after resolving failures without repeating completed cards', async () => {
  mockItems.push(
    { id: 'two', type: 'note', title: 'Failed note', text: 'Content' },
    { id: 'three', type: 'note', title: 'Pending note', text: 'Content' }
  );
  mockReviewCards.mockResolvedValueOnce({
    total: 3,
    completed: 2,
    updated: 1,
    skipped: 0,
    failed: 1,
    cancelled: false,
    error: 'limit',
    failedItemIds: ['two'],
    remainingItemIds: ['three'],
  });
  const view = await render(<ReviewCardsSettings mode="external" localReady={false} />);
  await fireEvent.press(view.getByLabelText('Review 3 cards'));
  await waitFor(() => expect(view.getByLabelText('Retry 1 failed card')).toBeEnabled());
  await fireEvent.press(view.getByLabelText('Retry 1 failed card'));
  await waitFor(() => expect(view.getByLabelText('Review 1 remaining card')).toBeEnabled());
  await fireEvent.press(view.getByLabelText('Review 1 remaining card'));
  await waitFor(() => expect(mockReviewCards).toHaveBeenCalledTimes(3));
  expect(mockReviewCards.mock.calls[1][0].items.map((item) => item.id)).toEqual(['two']);
  expect(mockReviewCards.mock.calls[2][0].items.map((item) => item.id)).toEqual(['three']);
});

it('keeps previously failed cards in the retry queue when a retry stops early', async () => {
  mockItems.push(
    { id: 'two', type: 'note', title: 'Failed note', text: 'Content' },
    { id: 'three', type: 'note', title: 'Another failed note', text: 'Content' }
  );
  mockReviewCards
    .mockResolvedValueOnce({
      total: 3,
      completed: 3,
      updated: 1,
      skipped: 0,
      failed: 2,
      cancelled: false,
      failedItemIds: ['two', 'three'],
      remainingItemIds: [],
    })
    .mockResolvedValueOnce({
      total: 2,
      completed: 1,
      updated: 0,
      skipped: 0,
      failed: 1,
      cancelled: false,
      error: 'limit',
      failedItemIds: ['two'],
      remainingItemIds: ['three'],
    });
  const view = await render(<ReviewCardsSettings mode="external" localReady={false} />);
  await fireEvent.press(view.getByLabelText('Review 3 cards'));
  await waitFor(() => expect(view.getByLabelText('Retry 2 failed cards')).toBeEnabled());
  await fireEvent.press(view.getByLabelText('Retry 2 failed cards'));
  await waitFor(() => expect(mockReviewCards).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(view.getByLabelText('Retry 2 failed cards')).toBeEnabled());
  expect(view.queryByLabelText('Review 3 cards')).toBeNull();
});
