import { fireEvent, render, screen } from '@testing-library/react-native';
import ProfileScreen from '@/app/(tabs)/profile';
import { localDayKey } from '@/lib/library/activity';
import type { LibraryItem } from '@/lib/library/types';
import type { LibraryState } from '@/hooks/useLibrary';

jest.mock('@/components/effects/TabSlideTransition', () => ({
  TabSlideTransition: ({ children }: { children: React.ReactNode }) => children,
}));

const mockNavigate = jest.fn(),
  mockPush = jest.fn(),
  mockSearch = jest.fn(),
  mockClearTag = jest.fn(),
  mockRefresh = jest.fn();
let mockState: LibraryState;
let mockSource = { kind: 'local', name: 'First library' };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-router', () => ({
  router: {
    navigate: (...args: unknown[]) => mockNavigate(...args),
    push: (...args: unknown[]) => mockPush(...args),
  },
}));
jest.mock('@/hooks/useLibrary', () => {
  const hooks = {
    useLibrary: () => ({
      state: mockState,
      source: mockSource,
      currentFolderName: 'Test library',
      setSearchQuery: mockSearch,
      clearSearchTag: mockClearTag,
      refresh: mockRefresh,
    }),
  };
  return { ...hooks, useLibraryData: hooks.useLibrary, useLibrarySearchActions: hooks.useLibrary };
});
jest.mock('@/components/Button', () => ({
  Button: ({
    accessibilityLabel,
    onPress,
  }: {
    accessibilityLabel: string;
    onPress: () => void;
  }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Pressable, Text } = require('react-native');
    return (
      <Pressable accessibilityLabel={accessibilityLabel} onPress={onPress}>
        <Text>{accessibilityLabel}</Text>
      </Pressable>
    );
  },
}));
const createdAt = new Date().toISOString();
const note: LibraryItem = {
  id: 'note',
  type: 'note',
  version: 1,
  text: 'test',
  createdAt,
  updatedAt: createdAt,
};
const ready = (items: LibraryItem[]) => {
  mockState = { status: 'ready', result: { items, issues: [], pendingDownloads: 0 } };
};
beforeEach(() => {
  jest.clearAllMocks();
  mockSource = { kind: 'local', name: 'First library' };
  ready([note]);
});
it('shows only the added-cards calendar and heatmap, and opens settings', async () => {
  await render(<ProfileScreen />);
  expect(screen.getByRole('header', { name: 'Profile' })).toBeTruthy();
  expect(screen.getByText('Added cards')).toBeTruthy();
  expect(screen.getAllByText('Annual additions').length).toBeGreaterThan(0);
  expect(screen.queryByText('Completed cards')).toBeNull();
  expect(screen.queryByText('Completion history')).toBeNull();
  expect(screen.queryByLabelText(/cards completed$/)).toBeNull();
  await fireEvent.press(screen.getByLabelText('Settings'));
  expect(mockPush).toHaveBeenCalledWith('/settings');
});
it('opens a calendar day on the board and resets previous filters', async () => {
  await render(<ProfileScreen />);
  await fireEvent.press(screen.getAllByLabelText(/, 1 cards added$/)[0]);
  expect(mockSearch).toHaveBeenCalledWith('');
  expect(mockClearTag).toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: '/board',
    params: {
      addedOn: localDayKey(new Date(createdAt)),
      activityToken: expect.any(String),
      folderKind: '',
      folderKey: '',
    },
  });
});
it('handles loading, errors, retry, and an empty library', async () => {
  mockState = { status: 'loading' };
  const view = await render(<ProfileScreen />);
  expect(screen.getByLabelText('Loading profile')).toBeTruthy();
  mockState = { status: 'error', error: 'test' };
  await view.rerender(<ProfileScreen />);
  await fireEvent.press(screen.getByLabelText('Retry loading library'));
  expect(mockRefresh).toHaveBeenCalled();
  ready([]);
  await view.rerender(<ProfileScreen />);
  expect(screen.getByText('Save your first card to start your library activity.')).toBeTruthy();
});
it('refreshes stats when the loaded library changes', async () => {
  const view = await render(<ProfileScreen />);
  ready([]);
  await view.rerender(<ProfileScreen />);
  expect(screen.queryByText('First card saved')).toBeNull();
  expect(screen.getByText('Save your first card to start your library activity.')).toBeTruthy();
});
