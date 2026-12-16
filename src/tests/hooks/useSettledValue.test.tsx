import { act, renderHook } from '@testing-library/react-native';
import { useSettledValue } from '@/hooks/useSettledValue';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('returns the initial value right away', async () => {
  const view = await renderHook(() => useSettledValue('a', 100));
  expect(view.result.current).toBe('a');
});

it('updates only after the value stays unchanged for the delay', async () => {
  const view = await renderHook((value: string) => useSettledValue(value, 100), {
    initialProps: 'a',
  });
  await view.rerender('ab');
  await act(async () => jest.advanceTimersByTime(60));
  await view.rerender('abc');
  await act(async () => jest.advanceTimersByTime(60));
  expect(view.result.current).toBe('a');
  await act(async () => jest.advanceTimersByTime(40));
  expect(view.result.current).toBe('abc');
});
