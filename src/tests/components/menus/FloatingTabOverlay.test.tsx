import { renderHook } from '@testing-library/react-native';
import React from 'react';
import { Platform, Text } from 'react-native';

import { clearOverlayIfCurrent, useTabBarTop } from '@/components/menus/FloatingTabOverlay';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 83, left: 0 }),
}));

it('keeps a newer screen overlay when an older screen loses focus', () => {
  const boardOverlay = <Text>Board controls</Text>;
  const folderOverlay = <Text>Folder controls</Text>;

  expect(clearOverlayIfCurrent(folderOverlay, boardOverlay)).toBe(folderOverlay);
  expect(clearOverlayIfCurrent(boardOverlay, boardOverlay)).toBeNull();
});

describe('useTabBarTop', () => {
  const originalOS = Platform.OS;
  afterEach(() => {
    Platform.OS = originalOS;
  });

  it('on iOS uses the tab screen inset, which already covers the native tab bar', async () => {
    Platform.OS = 'ios';
    const { result } = await renderHook(() => useTabBarTop());
    expect(result.current).toBe(83);
  });

  it('on Android adds the Material navigation bar above the system inset', async () => {
    Platform.OS = 'android';
    const { result } = await renderHook(() => useTabBarTop());
    expect(result.current).toBe(83 + 80);
  });
});
