import { ProgressiveBlur } from '@/components/effects/ProgressiveBlur';
import type { ReactNode, RefObject } from 'react';
import { Text, View } from 'react-native';

/** Height of the header's buttons row. */
export const SCREEN_HEADER_ROW_HEIGHT = 44;
/** Gap between the top edge (status bar) and the header row. */
export const SCREEN_HEADER_OFFSET = 8;
/** Space the header takes below `top`; pad scroll content by at least this much. */
export const SCREEN_HEADER_HEIGHT = SCREEN_HEADER_OFFSET + SCREEN_HEADER_ROW_HEIGHT;

/**
 * Progressive blur behind a floating header, the same treatment as the reading mode header.
 * Pass `blurTarget` (a BlurTargetView ref wrapping the content) for a real blur on Android.
 */
export function ScreenHeaderBackdrop({
  top,
  blurTarget,
  extraHeight = 0,
}: {
  top: number;
  blurTarget?: RefObject<View | null>;
  /** Extends the blur below the header, e.g. over a floating search field. */
  extraHeight?: number;
}) {
  return (
    <ProgressiveBlur
      edge="top"
      height={top + SCREEN_HEADER_HEIGHT + 28 + extraHeight}
      intensity={55}
      darkLayerOpacity={0.9}
      blurTarget={blurTarget}
      style={{ zIndex: 20 }}
    />
  );
}

/** Centered header title, styled like the reading mode header title. */
export function ScreenHeaderTitle({ children }: { children: ReactNode }) {
  return (
    <Text
      numberOfLines={1}
      accessibilityRole="header"
      className="flex-1 px-3 text-center font-sans-semibold text-base text-gray11"
    >
      {children}
    </Text>
  );
}

/**
 * Floating screen header: a button on the left, a centered title and a button on the right,
 * over a progressive blur. Content scrolls underneath it.
 */
export function ScreenHeader({
  top,
  title,
  left,
  right,
  blurTarget,
  blur = true,
  blurExtraHeight = 0,
  testID,
}: {
  top: number;
  title: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  blurTarget?: RefObject<View | null>;
  /** Set to false when nothing scrolls under the header (fixed content below it). */
  blur?: boolean;
  /** Extends the blur below the header, e.g. over a floating search field. */
  blurExtraHeight?: number;
  testID?: string;
}) {
  return (
    <>
      {blur && (
        <ScreenHeaderBackdrop top={top} blurTarget={blurTarget} extraHeight={blurExtraHeight} />
      )}
      <View
        testID={testID}
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: top + SCREEN_HEADER_OFFSET,
          left: 20,
          right: 20,
          height: SCREEN_HEADER_ROW_HEIGHT,
          zIndex: 50,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <View style={{ minWidth: SCREEN_HEADER_ROW_HEIGHT, alignItems: 'flex-start' }}>{left}</View>
        <ScreenHeaderTitle>{title}</ScreenHeaderTitle>
        <View style={{ minWidth: SCREEN_HEADER_ROW_HEIGHT, alignItems: 'flex-end' }}>{right}</View>
      </View>
    </>
  );
}
