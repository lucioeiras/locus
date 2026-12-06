import { fireEvent, render } from '@testing-library/react-native';

import { BoardFilters } from '@/components/board/BoardFilters';
import { setActiveLanguage } from '@/lib/i18n/locale';
import { ITEM_TYPES } from '@/lib/library/types';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

beforeEach(() => {
  setActiveLanguage('en');
});

async function renderFilters(props?: Partial<React.ComponentProps<typeof BoardFilters>>) {
  return render(
    <BoardFilters
      top={64}
      dateGrouping="year"
      onSelectDateGrouping={jest.fn()}
      selectedType={null}
      onSelectType={jest.fn()}
      showArchived={false}
      onToggleArchived={jest.fn()}
      canClear={false}
      onClear={jest.fn()}
      {...props}
    />
  );
}

it('opens one menu with the filters and a disabled clear action when nothing is active', async () => {
  const view = await renderFilters();
  const trigger = view.getByRole('button', { name: 'Filters', expanded: false });

  expect(view.getAllByRole('button')).toHaveLength(1);
  expect(view.queryByText('Filters')).toBeNull();
  expect(view.queryByTestId(/^board-filters-/)).toBeNull();

  await fireEvent.press(trigger);
  expect(view.getByRole('button', { name: 'Filters', expanded: true })).toBeTruthy();
  expect(view.getByTestId('board-filters-main')).toBeTruthy();
  expect(view.getAllByRole('menuitem').map((item) => item.props.accessibilityLabel)).toEqual([
    'Group by date: Year',
    'Type: All',
    'Archived',
    'Clear filters',
  ]);
  expect(view.getAllByTestId('board-filters-divider')).toHaveLength(2);
  expect(view.queryByRole('menuitem', { name: 'Status: All' })).toBeNull();
  expect(view.getByRole('menuitem', { name: 'Type: All' })).toBeTruthy();
  expect(view.getByRole('menuitem', { name: 'Archived', selected: false })).toBeTruthy();
  expect(view.getByRole('menuitem', { name: 'Clear filters', disabled: true })).toBeTruthy();
});

it('clears active filters and closes the menu', async () => {
  const onClear = jest.fn();
  const view = await renderFilters({ canClear: true, onClear });

  await fireEvent.press(view.getByRole('button', { name: 'Filters' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Clear filters', disabled: false }));

  expect(onClear).toHaveBeenCalledTimes(1);
  expect(view.queryByTestId('board-filters-main')).toBeNull();
});

it('can return from the type submenu to toggle archived cards', async () => {
  const onToggleArchived = jest.fn();
  const view = await renderFilters({ onToggleArchived, showArchived: true });

  await fireEvent.press(view.getByRole('button', { name: 'Filters', selected: true }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Type: All' }));
  expect(view.getByTestId('board-filters-type')).toBeTruthy();
  expect(view.getAllByRole('menuitem')).toHaveLength(ITEM_TYPES.length + 2);
  await fireEvent.press(view.getByRole('menuitem', { name: 'Back to filters' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Archived', selected: true }));
  expect(onToggleArchived).toHaveBeenCalledTimes(1);
  expect(view.queryByTestId(/^board-filters-/)).toBeNull();
});

it('selects a card type from the type submenu', async () => {
  const onSelectType = jest.fn();
  const view = await renderFilters({ onSelectType });

  await fireEvent.press(view.getByRole('button', { name: 'Filters' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Type: All' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Books' }));
  expect(onSelectType).toHaveBeenCalledWith('book');
});

it.each(['All', 'Books'])('clears the selected type with %s', async (option) => {
  const onSelectType = jest.fn();
  const view = await renderFilters({ onSelectType, selectedType: 'book' });

  await fireEvent.press(view.getByRole('button', { name: 'Filters', selected: true }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Type: Books' }));
  expect(view.getByRole('menuitem', { name: 'Books', selected: true })).toBeTruthy();
  await fireEvent.press(view.getByRole('menuitem', { name: option }));
  expect(onSelectType).toHaveBeenCalledWith(null);
});

it('returns to the main menu on reopening after dismissal', async () => {
  const view = await renderFilters();

  await fireEvent.press(view.getByRole('button', { name: 'Filters' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Type: All' }));
  await fireEvent.press(view.getByRole('button', { name: 'Close filters' }));
  expect(view.queryByTestId(/^board-filters-/)).toBeNull();

  await fireEvent.press(view.getByRole('button', { name: 'Filters' }));
  expect(view.getByTestId('board-filters-main')).toBeTruthy();
});

it('chooses how to group the board by date', async () => {
  const onSelectDateGrouping = jest.fn();
  const view = await renderFilters({ onSelectDateGrouping });

  await fireEvent.press(view.getByRole('button', { name: 'Filters' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Group by date: Year' }));
  expect(view.getByTestId('board-filters-grouping')).toBeTruthy();
  expect(view.getAllByRole('menuitem').map((item) => item.props.accessibilityLabel)).toEqual([
    'Back to filters',
    "Don't group",
    'Day',
    'Week',
    'Month',
    'Year',
  ]);
  expect(view.getByRole('menuitem', { name: 'Year', selected: true })).toBeTruthy();
  await fireEvent.press(view.getByRole('menuitem', { name: 'Week' }));
  expect(onSelectDateGrouping).toHaveBeenCalledWith('week');
  expect(view.queryByTestId(/^board-filters-/)).toBeNull();
});

it('keeps the current grouping when choosing it again', async () => {
  const onSelectDateGrouping = jest.fn();
  const view = await renderFilters({ onSelectDateGrouping });

  await fireEvent.press(view.getByRole('button', { name: 'Filters' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Group by date: Year' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Year', selected: true }));
  expect(onSelectDateGrouping).toHaveBeenCalledWith('year');
});

it('does not treat grouping as an active filter', async () => {
  const view = await renderFilters({ dateGrouping: 'none' });

  await fireEvent.press(view.getByRole('button', { name: 'Filters', selected: false }));
  expect(view.getByRole('menuitem', { name: "Group by date: Don't group" })).toBeTruthy();
});
