import { useAppTheme } from '@/lib/theme';
import { Tabs } from 'expo-router';
import type { ComponentType } from 'react';
import { type ColorValue, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleUser as CircleUserFill } from '@keyline-icons/react-native/fill/icons/circle-user';
import { Folder as FolderFill } from '@keyline-icons/react-native/fill/icons/folder';
import { GridSquares as GridSquaresFill } from '@keyline-icons/react-native/fill/icons/grid-squares';
import { RotateCcw as RotateCcwFill } from '@keyline-icons/react-native/fill/icons/rotate-ccw';
import { CircleUser } from '@keyline-icons/react-native/icons/circle-user';
import { Folder } from '@keyline-icons/react-native/icons/folder';
import { GridSquares } from '@keyline-icons/react-native/icons/grid-squares';
import { RotateCcw } from '@keyline-icons/react-native/icons/rotate-ccw';

import { ProgressiveBlur } from '@/components/effects/ProgressiveBlur';
import { FloatingTabOverlayProvider } from '@/components/menus/FloatingTabOverlay';
import { translate, useLocalization } from '@/lib/i18n';

const iconSize = 26;
const TAB_PILL_WIDTH = 76;
const TAB_PILL_HEIGHT = 44;
/** Tab bar height above the bottom safe-area inset. */
const TAB_BAR_HEIGHT = 56;

type TabIconComponent = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

/**
 * Icon-only tabs: the selected tab shows Keyline's fill drawing on a rounded
 * pill; the rest use the stroke drawing with no background.
 */
function tabIcon(Stroke: TabIconComponent, Fill: TabIconComponent) {
  return function TabBarIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    const Icon = focused ? Fill : Stroke;
    return (
      <View
        testID={focused ? 'tab-pill-active' : undefined}
        className={`items-center justify-center rounded-full ${focused ? 'bg-gray3' : ''}`}
        style={{ width: TAB_PILL_WIDTH, height: TAB_PILL_HEIGHT }}
      >
        <Icon size={iconSize} color={color as string} strokeWidth={focused ? 2 : 1.5} />
      </View>
    );
  };
}

const BoardTabIcon = tabIcon(GridSquares, GridSquaresFill);
const FoldersTabIcon = tabIcon(Folder, FolderFill);
const ReviewTabIcon = tabIcon(RotateCcw, RotateCcwFill);
const ProfileTabIcon = tabIcon(CircleUser, CircleUserFill);

export default function TabLayout() {
  const { colors: themeColors } = useAppTheme();
  const insets = useSafeAreaInsets();
  useLocalization();
  return (
    <FloatingTabOverlayProvider>
      <Tabs
        initialRouteName="board"
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: themeColors.gray13,
          tabBarInactiveTintColor: themeColors.gray7,
          tabBarBackground: () => <ProgressiveBlur height={160} darkLayerOpacity={0.9} />,
          tabBarShowLabel: false,
          tabBarStyle: {
            position: 'absolute',
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            elevation: 0,
            height: TAB_BAR_HEIGHT + insets.bottom,
            paddingTop: 6,
            paddingBottom: insets.bottom,
            paddingHorizontal: 16,
          },
          tabBarItemStyle: {
            justifyContent: 'center',
            alignItems: 'center',
          },
          tabBarIconStyle: {
            width: TAB_PILL_WIDTH,
            height: TAB_PILL_HEIGHT,
          },
        }}
      >
        <Tabs.Screen
          name="board"
          options={{
            title: translate('Board'),
            tabBarIcon: BoardTabIcon,
          }}
        />
        <Tabs.Screen
          name="folders"
          options={{
            title: translate('Folders'),
            tabBarIcon: FoldersTabIcon,
          }}
        />
        <Tabs.Screen
          name="review"
          options={{
            title: translate('Review'),
            tabBarIcon: ReviewTabIcon,
          }}
        />
        <Tabs.Screen name="add" options={{ href: null }} />
        <Tabs.Screen
          name="profile"
          options={{
            title: translate('Profile'),
            tabBarIcon: ProfileTabIcon,
          }}
        />
      </Tabs>
    </FloatingTabOverlayProvider>
  );
}
