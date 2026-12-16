import { render, screen } from '@testing-library/react-native';

import FoldersScreen from '@/app/(tabs)/folders';
import { FloatingTabOverlayProvider } from '@/components/menus/FloatingTabOverlay';
import type { LibraryState } from '@/hooks/useLibrary';
import { setActiveLanguage } from '@/lib/i18n/locale';

jest.mock('@/components/effects/TabSlideTransition', () => ({
  TabSlideTransition: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  return {
    router: { navigate: jest.fn() },
    useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const mockState: LibraryState = {
  status: 'ready',
  result: { items: [], issues: [] },
} as unknown as LibraryState;
const mockLibraryData = {
  source: { kind: 'local', name: 'Test library' },
  state: mockState,
  updateItems: jest.fn(),
};
const mockSearchActions = { setSearchQuery: jest.fn(), clearSearchTag: jest.fn() };
jest.mock('@/hooks/useLibrary', () => ({
  useLibraryData: () => mockLibraryData,
  useLibrarySearchActions: () => mockSearchActions,
}));

const mockGetLibraryFolders = jest.fn<Promise<string[]>, []>();
jest.mock('@/lib/library/storage', () => ({
  getSourceId: () => 'test-source',
  getLibraryFolders: () => mockGetLibraryFolders(),
  saveLibraryFolders: jest.fn(),
}));

const renderScreen = () =>
  render(
    <FloatingTabOverlayProvider>
      <FoldersScreen />
    </FloatingTabOverlayProvider>
  );

describe('Folders screen', () => {
  afterEach(() => {
    mockGetLibraryFolders.mockReset();
    setActiveLanguage('en');
  });

  it('shows the empty state when there are no folders', async () => {
    mockGetLibraryFolders.mockResolvedValue([]);
    await renderScreen();

    expect(await screen.findByText('No folders yet')).toBeTruthy();
    expect(
      screen.getByText('Group cards by tag. Each folder shows every card tagged with its name.')
    ).toBeTruthy();
  });

  it('shows folders instead of the empty state when folders exist', async () => {
    mockGetLibraryFolders.mockResolvedValue(['Read later']);
    await renderScreen();

    expect(await screen.findByLabelText('Read later, 0 cards')).toBeTruthy();
    expect(screen.queryByTestId('folders-empty-state')).toBeNull();
  });

  it('does not flash the empty state while folders are loading', async () => {
    mockGetLibraryFolders.mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(screen.queryByTestId('folders-empty-state')).toBeNull();
  });

  it('translates the empty state to Portuguese', async () => {
    setActiveLanguage('pt');
    mockGetLibraryFolders.mockResolvedValue([]);
    await renderScreen();

    expect(await screen.findByText('Ainda não há pastas')).toBeTruthy();
  });
});
