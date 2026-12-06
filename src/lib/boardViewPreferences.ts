import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DATE_GROUPINGS,
  DEFAULT_DATE_GROUPING,
  type DateGrouping,
} from '@/lib/library/dateGrouping';

export const BOARD_DATE_GROUPING_KEY = '@locus_board_date_grouping';

export function parseDateGrouping(value: string | null): DateGrouping {
  return DATE_GROUPINGS.find((grouping) => grouping === value) ?? DEFAULT_DATE_GROUPING;
}

export async function loadDateGrouping(): Promise<DateGrouping> {
  try {
    return parseDateGrouping(await AsyncStorage.getItem(BOARD_DATE_GROUPING_KEY));
  } catch {
    return DEFAULT_DATE_GROUPING;
  }
}

export async function saveDateGrouping(value: DateGrouping): Promise<void> {
  try {
    await AsyncStorage.setItem(BOARD_DATE_GROUPING_KEY, value);
  } catch {
    // Keep the active choice for this session when storage is unavailable.
  }
}
