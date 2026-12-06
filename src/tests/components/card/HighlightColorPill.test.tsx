import { fireEvent, render } from '@testing-library/react-native';
import { HighlightColorPill, PILL_METRICS } from '@/components/card/HighlightColorPill';

jest.mock('@/lib/theme', () => ({
  useAppTheme: () => ({
    colors: jest.requireActual('@/lib/theme/palette').palettes.light,
    isDark: false,
  }),
}));

it('shows the eight colors in order and reports the chosen one', async () => {
  const onSelect = jest.fn();
  const view = await render(<HighlightColorPill selected="yellow" onSelect={onSelect} />);
  const labels = ['Yellow', 'Orange', 'Red', 'Pink', 'Purple', 'Blue', 'Teal', 'Green'];
  expect(view.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual(
    labels
  );
  expect(view.getByLabelText('Yellow').props.accessibilityState.selected).toBe(true);
  await fireEvent.press(view.getByLabelText('Blue'));
  expect(onSelect).toHaveBeenCalledWith('blue');
  expect(view.queryByLabelText('Remove highlight')).toBeNull();
});

it('offers Remove only when a highlight is selected', async () => {
  const onRemove = jest.fn();
  const view = await render(
    <HighlightColorPill selected="teal" onSelect={jest.fn()} onRemove={onRemove} />
  );
  await fireEvent.press(view.getByLabelText('Remove highlight'));
  expect(onRemove).toHaveBeenCalledTimes(1);
});

it('fits with Remove on the narrowest iPhone (375pt minus 16pt margins)', () => {
  const { width } = PILL_METRICS;
  expect(width(true)).toBeLessThanOrEqual(375 - 32);
});
