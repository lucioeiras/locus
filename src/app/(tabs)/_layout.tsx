import { useAppTheme } from '@/lib/theme';
import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { FloatingTabOverlayProvider } from '@/components/menus/FloatingTabOverlay';
import { translate, useLocalization } from '@/lib/i18n';

/**
 * Keyline drawings rendered to template PNGs (see scripts/generate-tab-icons.ts):
 * stroke when idle, fill when selected. NativeTabs only takes image sources.
 */
const tabIcons = {
  board: {
    default: require('../../../assets/images/tabs/grid-squares.png'),
    selected: require('../../../assets/images/tabs/grid-squares-fill.png'),
  },
  folders: {
    default: require('../../../assets/images/tabs/folder.png'),
    selected: require('../../../assets/images/tabs/folder-fill.png'),
  },
  review: {
    default: require('../../../assets/images/tabs/rotate-ccw.png'),
    selected: require('../../../assets/images/tabs/rotate-ccw-fill.png'),
  },
  profile: {
    default: require('../../../assets/images/tabs/circle-user.png'),
    selected: require('../../../assets/images/tabs/circle-user-fill.png'),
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
  const { colors: themeColors } = useAppTheme();
  useLocalization();
  return (
    <FloatingTabOverlayProvider>
      <NativeTabs
        tintColor={themeColors.gray13}
        iconColor={{ default: themeColors.gray7, selected: themeColors.gray13 }}
        labelVisibilityMode="unlabeled"
        disableIndicator={false}
        indicatorColor={themeColors.gray3}
      >
        {tabs.map(({ name, title }) => (
          <NativeTabs.Trigger key={name} name={name} accessibilityLabel={translate(title)}>
            <NativeTabs.Trigger.Icon src={tabIcons[name]} renderingMode="template" />
            <NativeTabs.Trigger.Label hidden>{translate(title)}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </FloatingTabOverlayProvider>
  );
}
