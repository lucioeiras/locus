import TabLayout from '@/app/(tabs)/_layout';
import { render } from '@testing-library/react-native';

jest.mock('@keyline-icons/react-native/icons/circle-user', () => ({
  CircleUser: (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID: 'CircleUser' }),
}));
jest.mock('@keyline-icons/react-native/icons/folder', () => ({
  Folder: (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID: 'Folder' }),
}));
jest.mock('@keyline-icons/react-native/icons/grid-squares', () => ({
  GridSquares: (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID: 'GridSquares' }),
}));
jest.mock('@keyline-icons/react-native/icons/rotate-ccw', () => ({
  RotateCcw: (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID: 'RotateCcw' }),
}));
jest.mock('@keyline-icons/react-native/fill/icons/circle-user', () => ({
  CircleUser: (props: object) =>
    jest.requireActual('react').createElement(jest.requireActual('react-native').View, {
      ...props,
      testID: 'CircleUserFill',
    }),
}));
jest.mock('@keyline-icons/react-native/fill/icons/folder', () => ({
  Folder: (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID: 'FolderFill' }),
}));
jest.mock('@keyline-icons/react-native/fill/icons/grid-squares', () => ({
  GridSquares: (props: object) =>
    jest.requireActual('react').createElement(jest.requireActual('react-native').View, {
      ...props,
      testID: 'GridSquaresFill',
    }),
}));
jest.mock('@keyline-icons/react-native/fill/icons/rotate-ccw', () => ({
  RotateCcw: (props: object) =>
    jest.requireActual('react').createElement(jest.requireActual('react-native').View, {
      ...props,
      testID: 'RotateCcwFill',
    }),
}));

let mockFocused = false;
let mockColor = '#ffffff';
let mockScreenOptions: Record<string, unknown> | undefined;

jest.mock('expo-router', () => {
  const mockCreateElement = jest.requireActual('react').createElement;
  const { View } = jest.requireActual('react-native');
  return {
    Tabs: Object.assign(
      ({
        children,
        screenOptions,
      }: {
        children: React.ReactNode;
        screenOptions?: Record<string, unknown>;
      }) => {
        mockScreenOptions = screenOptions;
        return mockCreateElement(View, null, children);
      },
      {
        Screen: ({
          options,
        }: {
          options?: {
            tabBarIcon?: (props: { color: string; focused: boolean }) => React.ReactNode;
          };
        }) => options?.tabBarIcon?.({ color: mockColor, focused: mockFocused }) ?? null,
      }
    ),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('@/components/effects/ProgressiveBlur', () => ({ ProgressiveBlur: () => null }));
jest.mock('@/components/menus/FloatingTabOverlay', () => ({
  FloatingTabOverlayProvider: ({ children }: { children: React.ReactNode }) => children,
}));

it.each([false, true])('renders Keyline tab icons with focused=%s', async (focused) => {
  mockFocused = focused;
  mockColor = focused ? '#ffffff' : '#71717a';
  const view = await render(<TabLayout />);
  for (const name of ['GridSquares', 'Folder', 'RotateCcw', 'CircleUser']) {
    const icon = view.getByTestId(focused ? `${name}Fill` : name);
    expect(view.queryByTestId(focused ? name : `${name}Fill`)).toBeNull();
    expect(icon.props.size).toBe(26);
    expect(icon.props.color).toBe(mockColor);
    expect(icon.props.strokeWidth).toBe(2);
  }
});

it('shows icon-only tabs with a rounded pill behind the selected tab', async () => {
  mockFocused = true;
  const focusedView = await render(<TabLayout />);
  expect(mockScreenOptions?.tabBarShowLabel).toBe(false);
  expect(mockScreenOptions?.tabBarStyle).toMatchObject({ height: 8 + 56 + 34, paddingBottom: 34 });
  const pills = focusedView.getAllByTestId('tab-pill-active');
  expect(pills).toHaveLength(4);
  expect(pills[0].props.className).toContain('bg-gray3');
  expect(pills[0].props.className).toContain('rounded-full');

  mockFocused = false;
  const unfocusedView = await render(<TabLayout />);
  expect(unfocusedView.queryByTestId('tab-pill-active')).toBeNull();
});

it('draws the tabs on a glass capsule', async () => {
  await render(<TabLayout />);
  const Background = mockScreenOptions?.tabBarBackground as () => React.ReactElement;
  const background = await render(<Background />);
  expect(background.getByTestId('tab-bar-capsule')).toBeTruthy();
});
