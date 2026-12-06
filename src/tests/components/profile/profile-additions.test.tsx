import { ScrollView } from 'react-native';
import { getYearWeeks, localDayKey } from '@/lib/library/activity';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AdditionHeatmap } from '@/components/profile/AdditionHeatmap';

it('opens a heatmap day and allows selecting a past addition year', async () => {
  const onPressDate = jest.fn();
  await render(<AdditionHeatmap byDay={{ '2024-01-02': 4 }} onPressDate={onPressDate} />);
  await fireEvent.press(screen.getByLabelText(`Activity year: ${new Date().getFullYear()}`));
  await fireEvent.press(screen.getByLabelText('2024'));
  await fireEvent.press(screen.getByTestId('heatmap-day-2024-01-02'));
  expect(onPressDate).toHaveBeenCalledWith('2024-01-02');
  expect(screen.queryByTestId('heatmap-day-2024-02-29')).toBeTruthy();
});
it('disables future days', async () => {
  const nextYear = new Date().getFullYear() + 1;
  const onPressDate = jest.fn();
  await render(<AdditionHeatmap byDay={{ [`${nextYear}-01-01`]: 1 }} onPressDate={onPressDate} />);
  await fireEvent.press(screen.getByLabelText(`Activity year: ${nextYear - 1}`));
  await fireEvent.press(screen.getByLabelText(String(nextYear)));
  await fireEvent.press(screen.getByTestId(`heatmap-day-${nextYear}-01-01`));
  expect(onPressDate).not.toHaveBeenCalled();
});

it('centers the current week after measuring the chart', async () => {
  const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
  try {
    await render(<AdditionHeatmap byDay={{}} onPressDate={jest.fn()} />);
    const chart = screen.getByLabelText('Annual additions');
    const weeks = getYearWeeks(new Date().getFullYear(), false);
    const width = weeks.length * 16;
    const index = weeks.findIndex((week) => week.includes(localDayKey(new Date())));
    await fireEvent(chart, 'layout', { nativeEvent: { layout: { width: 280 } } });
    await fireEvent(chart, 'contentSizeChange', width, 136);
    expect(scrollTo).toHaveBeenLastCalledWith({
      x: Math.max(0, Math.min(index * 16 + 8 - 140, width - 280)),
      animated: false,
    });
  } finally {
    scrollTo.mockRestore();
  }
});
