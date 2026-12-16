import { AdditionHeatmap } from '@/components/profile/AdditionHeatmap';
import { Button } from '@/components/Button';
import { LocalizedText } from '@/components/LocalizedText';
import { ActivityCalendar } from '@/components/profile/ActivityCalendar';
import { useLibraryData, useLibrarySearchActions } from '@/hooks/useLibrary';
import { translate, useLocalization } from '@/lib/i18n';
import { getLibraryActivity } from '@/lib/library/activity';
import { useAppTheme } from '@/lib/theme';
import { router } from 'expo-router';
import { Settings } from '@keyline-icons/react-native/icons/settings';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurTargetView } from 'expo-blur';
import { ScreenHeader, SCREEN_HEADER_HEIGHT } from '@/components/ScreenHeader';
import { TabSlideTransition } from '@/components/effects/TabSlideTransition';

function ProfileScreen() {
  const { colors: themeColors } = useAppTheme();
  useLocalization();
  const { state, source, refresh } = useLibraryData();
  const insets = useSafeAreaInsets();
  const blurTargetRef = useRef<View>(null);
  const { setSearchQuery, clearSearchTag } = useLibrarySearchActions();
  const currentYear = new Date().getFullYear();
  const [month, setMonth] = useState(() => new Date(currentYear, new Date().getMonth(), 1));
  const items = useMemo(() => (state.status === 'ready' ? state.result.items : []), [state]);
  const activity = useMemo(() => getLibraryActivity(items), [items]);
  const openDay = (day: string) => {
    setSearchQuery('');
    clearSearchTag();
    router.navigate({
      pathname: '/board',
      params: {
        addedOn: day,
        activityToken: String(Date.now()),
        folderKind: '',
        folderKey: '',
      },
    });
  };
  return (
    <View className="flex-1 bg-gray2">
      <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
        <ScrollView
          contentContainerClassName="pb-40"
          contentContainerStyle={{ paddingTop: insets.top + SCREEN_HEADER_HEIGHT + 8 }}
          showsVerticalScrollIndicator={false}
        >
          {state.status === 'loading' && (
            <ActivityIndicator
              accessibilityLabel={translate('Loading profile')}
              color={themeColors.gray7}
            />
          )}
          {state.status === 'error' && (
            <View className="gap-4 px-8">
              <Text className="font-sans text-base text-gray9">
                <LocalizedText>Could not load your library.</LocalizedText>
              </Text>
              <Button
                accessibilityLabel={translate('Retry loading library')}
                text={translate('Try again')}
                onPress={() => void refresh()}
              />
            </View>
          )}

          {state.status === 'ready' && (
            <>
              {activity.total === 0 && (
                <Text className="px-8 pt-6 font-sans text-base text-gray9">
                  <LocalizedText>
                    Save your first card to start your library activity.
                  </LocalizedText>
                </Text>
              )}

              <View className="px-8 py-6">
                <Text className="mb-2 font-sans-semibold text-sm uppercase tracking-wider text-gray11">
                  <LocalizedText>Added cards</LocalizedText>
                </Text>
                <Text className="mb-4 font-sans text-sm text-gray7">
                  <LocalizedText>Tap a day to see the cards you saved.</LocalizedText>
                </Text>
                <ActivityCalendar
                  month={month}
                  byDay={activity.byDay}
                  onChangeMonth={setMonth}
                  onPressDate={openDay}
                />
              </View>

              <AdditionHeatmap
                key={`additions:${JSON.stringify(source)}`}
                byDay={activity.byDay}
                onPressDate={openDay}
              />
            </>
          )}
        </ScrollView>
      </BlurTargetView>
      <ScreenHeader
        top={insets.top}
        blurTarget={blurTargetRef}
        title={translate('Profile')}
        right={
          <Button
            accessibilityLabel={translate('Settings')}
            size="small"
            icon={<Settings size={20} color={themeColors.gray13} />}
            onPress={() => router.push('/settings')}
          />
        }
      />
    </View>
  );
}

export default function ProfileScreenTab() {
  return (
    <TabSlideTransition tab="profile">
      <ProfileScreen />
    </TabSlideTransition>
  );
}
