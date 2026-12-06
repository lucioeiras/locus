import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
import { BlurView } from 'expo-blur';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Keyboard,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardDetailContent } from '@/components/card/CardDetailContent';
import { useLibraryData, useLibrarySearchActions } from '@/hooks/useLibrary';
import type { LibraryItemType } from '@/lib/library/types';

const SCREEN_HEIGHT = Dimensions.get('window').height;

export default function CardDetailScreen() {
  const { colors: themeColors, isDark } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { state } = useLibraryData();
  const { selectTag, selectCardType, setSearchQuery, clearSearchTag } = useLibrarySearchActions();

  const item = useMemo(() => {
    if (state.status !== 'ready') return null;
    return state.result.items.find((i) => i.id === id) ?? null;
  }, [state, id]);

  const [translateY] = useState(() => new Animated.Value(0));
  const [isDismissing, setIsDismissing] = useState(false);

  const dismissScreen = useCallback(() => {
    if (isDismissing) return;
    setIsDismissing(true);
    Animated.timing(translateY, {
      toValue: SCREEN_HEIGHT,
      duration: 220,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) {
        setIsDismissing(false);
        return;
      }
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/board');
      }
    });
  }, [isDismissing, translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          return gestureState.dy > 8 && Math.abs(gestureState.dx) < Math.abs(gestureState.dy);
        },
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dy > 0) {
            translateY.setValue(gestureState.dy);
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 120 || gestureState.vy > 0.6) {
            dismissScreen();
          } else {
            Animated.spring(translateY, {
              toValue: 0,
              bounciness: 4,
              useNativeDriver: true,
            }).start();
          }
        },
      }),
    [translateY, dismissScreen]
  );

  const handleSelectTag = useCallback(
    (tag: string) => {
      if (isDismissing) return;
      setIsDismissing(true);
      selectTag(tag);
      Animated.timing(translateY, {
        toValue: SCREEN_HEIGHT,
        duration: 200,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          setIsDismissing(false);
          return;
        }
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/board');
        }
      });
    },
    [isDismissing, translateY, selectTag]
  );

  const handleSelectType = useCallback(
    (type: LibraryItemType, label: string) => {
      if (isDismissing) return;
      setIsDismissing(true);
      selectCardType(type, label);
      Animated.timing(translateY, {
        toValue: SCREEN_HEIGHT,
        duration: 200,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          setIsDismissing(false);
          return;
        }
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/board');
        }
      });
    },
    [isDismissing, translateY, selectCardType]
  );

  const handleSelectFolder = useCallback(
    (name: string) => {
      if (isDismissing) return;
      setIsDismissing(true);
      setSearchQuery('');
      clearSearchTag();
      Animated.timing(translateY, {
        toValue: SCREEN_HEIGHT,
        duration: 200,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          setIsDismissing(false);
          return;
        }
        router.replace({
          pathname: '/board',
          params: { folderKind: 'tag', folderKey: name },
        });
      });
    },
    [isDismissing, translateY, setSearchQuery, clearSearchTag]
  );

  if (!item) {
    return (
      <View className="flex-1 bg-black/70 items-center justify-center">
        <ActivityIndicator size="large" color="#FFFFFF" />
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} className="flex-1">
      {/* Background Blur + Dark Layer */}
      <BlurView intensity={64} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: colorWithAlpha(themeColors.gray2, item?.type === 'note' ? 'E6' : '66'),
          },
        ]}
      />

      <Animated.View
        style={[
          styles.animatedContainer,
          {
            transform: [{ translateY }],
          },
        ]}
      >
        {/* Swipe Down Drag Handle Area, floating so content scrolls up to the screen edge */}
        <Pressable
          onPress={() => Keyboard.dismiss()}
          {...panResponder.panHandlers}
          className="absolute left-0 right-0 z-20 w-full items-center py-2"
          style={{ top: Math.max(insets.top, 12) }}
        >
          <View className="w-12 h-1.5 rounded-full bg-gray7/70 active:bg-gray10" />
        </Pressable>

        <CardDetailContent
          key={item.id}
          item={item}
          onDismiss={dismissScreen}
          onSelectTag={handleSelectTag}
          onSelectFolder={handleSelectFolder}
          onSelectType={handleSelectType}
          contentInsetTop={Math.max(insets.top, 12) + DRAG_HANDLE_HEIGHT}
        />
      </Animated.View>
    </View>
  );
}

// py-2 (8 + 8) around the 6px handle bar
const DRAG_HANDLE_HEIGHT = 22;

const styles = StyleSheet.create({
  animatedContainer: {
    flex: 1,
    width: '100%',
  },
});
