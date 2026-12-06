import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useBoardDateGrouping } from '@/hooks/useBoardDateGrouping';
import { BOARD_DATE_GROUPING_KEY, parseDateGrouping } from '@/lib/boardViewPreferences';

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

it('parses stored values and falls back to grouping by year', () => {
  expect(parseDateGrouping(null)).toBe('year');
  expect(parseDateGrouping('week')).toBe('week');
  expect(parseDateGrouping('none')).toBe('none');
  expect(parseDateGrouping('decade')).toBe('year');
  expect(parseDateGrouping('{"x":1}')).toBe('year');
});

it('starts grouped by year and loads the saved choice', async () => {
  await AsyncStorage.setItem(BOARD_DATE_GROUPING_KEY, 'month');
  const { result } = await renderHook(() => useBoardDateGrouping());
  expect(['year', 'month']).toContain(result.current.dateGrouping);
  await waitFor(() => expect(result.current.dateGrouping).toBe('month'));
});

it('starts grouped by year when nothing is saved', async () => {
  const { result } = await renderHook(() => useBoardDateGrouping());
  await waitFor(() => expect(AsyncStorage.getItem).toHaveBeenCalledWith(BOARD_DATE_GROUPING_KEY));
  expect(result.current.dateGrouping).toBe('year');
});

it('saves a new choice', async () => {
  const { result } = await renderHook(() => useBoardDateGrouping());
  await waitFor(() => expect(AsyncStorage.getItem).toHaveBeenCalled());
  await act(async () => result.current.setDateGrouping('day'));
  expect(result.current.dateGrouping).toBe('day');
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(BOARD_DATE_GROUPING_KEY, 'day');
});
