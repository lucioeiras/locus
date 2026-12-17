import TabLayout from '@/app/(tabs)/_layout';
import { render } from '@testing-library/react-native';

type TriggerProps = { name: string; accessibilityLabel?: string; children?: React.ReactNode };

let mockTabsProps: Record<string, unknown> | undefined;
const mockTriggers: TriggerProps[] = [];

jest.mock('expo-router/unstable-native-tabs', () => {
  const { createElement } = jest.requireActual('react');
  const { View, Text } = jest.requireActual('react-native');
  const Trigger = Object.assign(
    (props: TriggerProps) => {
      mockTriggers.push(props);
      return createElement(View, { testID: `trigger-${props.name}` }, props.children);
    },
    {
      Icon: (props: object) => createElement(View, { ...props, testID: 'trigger-icon' }),
      Label: ({ hidden, children }: { hidden?: boolean; children?: string }) =>
        createElement(Text, { testID: 'trigger-label', hidden }, children),
    }
  );
  return {
    NativeTabs: Object.assign(
      ({ children, ...props }: { children: React.ReactNode }) => {
        mockTabsProps = props;
        return createElement(View, null, children);
      },
      { Trigger }
    ),
  };
});
let mockDark = false;
jest.mock('@/lib/theme', () => {
  const { palettes } = jest.requireActual('@/lib/theme/palette');
  return {
    useAppTheme: () => ({
      colors: mockDark ? palettes.dark : palettes.light,
      isDark: mockDark,
    }),
  };
});
jest.mock('@/components/menus/FloatingTabOverlay', () => ({
  FloatingTabOverlayProvider: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(() => {
  mockTriggers.length = 0;
});

it('uses the native tab bar with the four tabs in order', async () => {
  await render(<TabLayout />);
  expect(mockTriggers.map((t) => t.name)).toEqual(['board', 'folders', 'review', 'profile']);
  expect(mockTriggers.map((t) => t.accessibilityLabel)).toEqual([
    'Board',
    'Folders',
    'Review',
    'Profile',
  ]);
});

it('shows icon-only tabs with stroke and fill Keyline images', async () => {
  const view = await render(<TabLayout />);
  expect(mockTabsProps?.labelVisibilityMode).toBe('unlabeled');
  for (const label of view.getAllByTestId('trigger-label')) {
    expect(label.props.hidden).toBe(true);
  }
  const icons = view.getAllByTestId('trigger-icon');
  expect(icons).toHaveLength(4);
  for (const icon of icons) {
    expect(icon.props.renderingMode).toBe('original');
    expect(icon.props.src.default).toBeDefined();
    expect(icon.props.src.selected).toBeDefined();
    expect(icon.props.src.selected).not.toBe(icon.props.src.default);
  }
});

it('tints the selected tab darker than the idle ones', async () => {
  await render(<TabLayout />);
  const iconColor = mockTabsProps?.iconColor as { default: string; selected: string };
  expect(iconColor.selected).toBe(mockTabsProps?.tintColor);
  expect(iconColor.default).not.toBe(iconColor.selected);
});

it('uses lighter idle icons in dark mode, matching the dark idle tint', async () => {
  const light = await render(<TabLayout />);
  const lightIdle = light.getAllByTestId('trigger-icon').map((icon) => icon.props.src.default);
  light.unmount();
  mockDark = true;
  const dark = await render(<TabLayout />);
  const darkIdle = dark.getAllByTestId('trigger-icon').map((icon) => icon.props.src.default);
  mockDark = false;
  darkIdle.forEach((src, index) => expect(src).not.toBe(lightIdle[index]));
});

it('minimizes the tab bar while scrolling down (iOS 26)', async () => {
  await render(<TabLayout />);
  expect(mockTabsProps?.minimizeBehavior).toBe('onScrollDown');
});
