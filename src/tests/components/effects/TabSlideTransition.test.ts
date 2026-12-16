import {
  resetTabSlideTransition,
  restingOffset,
  TAB_SLIDE_DISTANCE,
  takeTabSlideOffset,
} from '@/components/effects/TabSlideTransition';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'View' },
  Easing: { bezier: () => undefined },
  useAnimatedStyle: () => ({}),
  useReducedMotion: () => false,
  useSharedValue: (value: number) => ({ value, get: () => value, set: () => undefined }),
  withTiming: (value: number) => value,
}));

beforeEach(() => resetTabSlideTransition());

it('does not animate the first focused tab', () => {
  expect(takeTabSlideOffset('board')).toBe(0);
});

it('slides in from the right when moving to a tab further right', () => {
  takeTabSlideOffset('board');
  expect(takeTabSlideOffset('review')).toBe(TAB_SLIDE_DISTANCE);
});

it('slides in from the left when moving to a tab further left', () => {
  takeTabSlideOffset('profile');
  expect(takeTabSlideOffset('folders')).toBe(-TAB_SLIDE_DISTANCE);
});

it('does not animate when focus returns to the same tab (e.g. closing a card)', () => {
  takeTabSlideOffset('board');
  expect(takeTabSlideOffset('board')).toBe(0);
});

it('parks a hidden tab on its own side of the focused tab', () => {
  expect(restingOffset('profile', 'board')).toBe(TAB_SLIDE_DISTANCE);
  expect(restingOffset('board', 'review')).toBe(-TAB_SLIDE_DISTANCE);
});
