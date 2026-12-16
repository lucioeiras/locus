import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useContext,
  useState,
} from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const FloatingTabOverlayContext = createContext<Dispatch<SetStateAction<ReactNode>> | null>(null);

export function FloatingTabOverlayProvider({ children }: { children: ReactNode }) {
  const [overlay, setOverlay] = useState<ReactNode>(null);

  return (
    <FloatingTabOverlayContext.Provider value={setOverlay}>
      <View className="flex-1">{children}</View>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.overlay]}>
        {overlay}
      </View>
    </FloatingTabOverlayContext.Provider>
  );
}

export function useFloatingTabOverlay() {
  const setOverlay = useContext(FloatingTabOverlayContext);
  if (!setOverlay) {
    throw new Error('useFloatingTabOverlay must be used inside FloatingTabOverlayProvider');
  }
  return setOverlay;
}

/** Material 3 navigation bar height (Android NativeTabs). */
const ANDROID_TAB_BAR_HEIGHT = 80;

/**
 * Distance from the bottom of the window to the top of the native tab bar, for
 * placing floating overlays above it. Call it from a tab screen: on iOS each
 * native tab screen gets its own safe area whose bottom inset already covers
 * the tab bar; on Android the inset is only the system navigation bar.
 */
export function useTabBarTop() {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? insets.bottom : insets.bottom + ANDROID_TAB_BAR_HEIGHT;
}

export function clearOverlayIfCurrent(current: ReactNode, registered: ReactNode) {
  return current === registered ? null : current;
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 1000,
    elevation: 1000,
  },
});
