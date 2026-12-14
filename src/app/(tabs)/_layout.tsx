import { useAppTheme } from '@/lib/theme';
import { Tabs } from 'expo-router';
import type { ComponentType } from 'react';
import type { ColorValue } from 'react-native';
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

const iconSize = 28;

type TabIconComponent = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

/** Selected tab shows Keyline's fill drawing; the rest use the stroke drawing. */
function tabIcon(Stroke: TabIconComponent, Fill: TabIconComponent) {
  return function TabBarIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    const Icon = focused ? Fill : Stroke;
    return <Icon size={iconSize} color={color as string} strokeWidth={focused ? 2 : 1.5} />;
  };
}

const BoardTabIcon = tabIcon(GridSquares, GridSquaresFill);
const FoldersTabIcon = tabIcon(Folder, FolderFill);
const ReviewTabIcon = tabIcon(RotateCcw, RotateCcwFill);
const ProfileTabIcon = tabIcon(CircleUser, CircleUserFill);

export default function TabLayout() {
  const { colors: themeColors } = useAppTheme();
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
          tabBarStyle: {
            position: 'absolute',
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            elevation: 0,
            paddingTop: 8,
            paddingHorizontal: 24,
          },
          tabBarLabelStyle: {
            fontFamily: 'InstrumentSans_700Bold',
            fontSize: 10,
            marginTop: 4,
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
