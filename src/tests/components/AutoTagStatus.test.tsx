import { act, render, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';
import { AutoTagStatus } from '@/components/AutoTagStatus';

afterEach(() => jest.restoreAllMocks());

it.each(['waiting', 'generating'] as const)(
  'shows an animated tag with its loading label for %s',
  async (status) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = await render(<AutoTagStatus status={status} />);
    const label = 'Generating tags...';
    expect(view.getByRole('progressbar', { name: label }).props.accessibilityState).toEqual({
      busy: true,
    });
    expect(view.getByText(label)).toBeTruthy();
  }
);

it('does not animate when reduced motion is enabled and stops when it becomes enabled', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const start = jest.fn();
  const stop = jest.fn();
  const loop = jest.spyOn(Animated, 'loop').mockReturnValue({ start, stop, reset: jest.fn() });
  const subscription = jest.spyOn(AccessibilityInfo, 'addEventListener');
  const view = await render(<AutoTagStatus status="generating" />);
  expect(loop).not.toHaveBeenCalled();
  const calls = subscription.mock.calls as unknown as [string, (enabled: boolean) => void][];
  // Other subscribers (or a re-run effect) can register before the indicator's current
  // listener, so notify every reduce motion listener like the system would.
  const listeners = calls
    .filter(([event]) => event === 'reduceMotionChanged')
    .map(([, listener]) => listener);
  expect(listeners.length).toBeGreaterThan(0);
  await act(() => listeners.forEach((listener) => listener(false)));
  await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  await act(() => listeners.forEach((listener) => listener(true)));
  expect(stop).toHaveBeenCalledTimes(1);
  await view.unmount();
});

it('removes the indicator when generation finishes', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const view = await render(<AutoTagStatus status="generating" />);
  await view.rerender(<AutoTagStatus status="idle" />);
  expect(view.queryByRole('progressbar')).toBeNull();
});

it('keeps readable failure guidance instead of a loading animation', async () => {
  const view = await render(<AutoTagStatus status="credentials" />);
  expect(view.queryByRole('progressbar')).toBeNull();
  expect(view.getByText(/The API key was rejected or is missing/)).toBeTruthy();
});
