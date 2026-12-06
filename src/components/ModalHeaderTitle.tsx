import {
  SCREEN_HEADER_OFFSET,
  SCREEN_HEADER_ROW_HEIGHT,
  ScreenHeaderBackdrop,
  ScreenHeaderTitle,
} from '@/components/ScreenHeader';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Centered title and progressive blur for the add modals' header, between
 * ModalCloseButton and ModalSaveButton (reading mode header style).
 */
export function ModalHeaderTitle({
  children,
  embedded = false,
}: {
  children: ReactNode;
  embedded?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const top = embedded ? 0 : insets.top;

  return (
    <>
      <ScreenHeaderBackdrop top={top} />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: top + SCREEN_HEADER_OFFSET,
          left: 20 + SCREEN_HEADER_ROW_HEIGHT,
          right: 20 + SCREEN_HEADER_ROW_HEIGHT,
          height: SCREEN_HEADER_ROW_HEIGHT,
          zIndex: 30,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <ScreenHeaderTitle>{children}</ScreenHeaderTitle>
      </View>
    </>
  );
}
