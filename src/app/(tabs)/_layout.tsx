import { useAppTheme } from '@/lib/theme';
import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { FloatingTabOverlayProvider } from '@/components/menus/FloatingTabOverlay';
import { translate, useLocalization } from '@/lib/i18n';

/**
 * Keyline drawings pre-rendered to PNGs (scripts/generate-tab-icons.mjs): thin
 * gray stroke when idle, fill when selected. They are pre-colored and drawn as
 * `original` because iOS 26's Liquid Glass tab bar ignores the idle tint of
 * template images (idle icons came out black). NativeTabs only takes images.
 */
const idleIcons = {
  light: {
    board: require('../../../assets/images/tabs/grid-squares.png'),
    folders: require('../../../assets/images/tabs/folder.png'),
    review: require('../../../assets/images/tabs/rotate-ccw.png'),
    profile: require('../../../assets/images/tabs/circle-user.png'),
  },
  dark: {
    board: require('../../../assets/images/tabs/grid-squares-dark.png'),
    folders: require('../../../assets/images/tabs/folder-dark.png'),
    review: require('../../../assets/images/tabs/rotate-ccw-dark.png'),
    profile: require('../../../assets/images/tabs/circle-user-dark.png'),
  },
} as const;

const selectedIcons = {
  light: {
    board: require('../../../assets/images/tabs/grid-squares-fill.png'),
    folders: require('../../../assets/images/tabs/folder-fill.png'),
    review: require('../../../assets/images/tabs/rotate-ccw-fill.png'),
    profile: require('../../../assets/images/tabs/circle-user-fill.png'),
  },
  dark: {
    board: require('../../../assets/images/tabs/grid-squares-fill-dark.png'),
    folders: require('../../../assets/images/tabs/folder-fill-dark.png'),
    review: require('../../../assets/images/tabs/rotate-ccw-fill-dark.png'),
    profile: require('../../../assets/images/tabs/circle-user-fill-dark.png'),
  },
} as const;

const tabs = [
  { name: 'board', title: 'Board' },
  { name: 'folders', title: 'Folders' },
  { name: 'review', title: 'Review' },
  { name: 'profile', title: 'Profile' },
] as const;

/** System tab bar (Liquid Glass on iOS 26, Material on Android), icon-only. */
export default function TabLayout() {
  const { colors: themeColors, isDark } = useAppTheme();
  const scheme = isDark ? 'dark' : 'light';
  const idle = idleIcons[scheme];
  const selected = selectedIcons[scheme];
  useLocalization();
  return (
    <FloatingTabOverlayProvider>
      <NativeTabs
        tintColor={themeColors.gray13}
        iconColor={{ default: themeColors.gray7, selected: themeColors.gray13 }}
        labelVisibilityMode="unlabeled"
        disableIndicator={false}
        indicatorColor={themeColors.gray3}
        // iOS 26+: the Liquid Glass bar shrinks while scrolling down, expands back up.
        minimizeBehavior="onScrollDown"
      >
        {tabs.map(({ name, title }) => (
          <NativeTabs.Trigger key={name} name={name} accessibilityLabel={translate(title)}>
            <NativeTabs.Trigger.Icon
              src={{ default: idle[name], selected: selected[name] }}
              renderingMode="original"
            />
            <NativeTabs.Trigger.Label hidden>{translate(title)}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </FloatingTabOverlayProvider>
  );
}
