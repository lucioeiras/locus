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
      selectedType={null}
      onSelectType={jest.fn()}
      selectedStatus={null}
      onSelectStatus={jest.fn()}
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
  expect(view.getAllByRole('menuitem')).toHaveLength(4);
  expect(view.getByRole('menuitem', { name: 'Status: All' })).toBeTruthy();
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

it('opens the status submenu and closes it when a status is picked', async () => {
  const onSelectStatus = jest.fn();
  const view = await renderFilters({ onSelectStatus });

  await fireEvent.press(view.getByRole('button', { name: 'Filters' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Status: All' }));
  expect(view.getByTestId('board-filters-status')).toBeTruthy();
  expect(view.getByRole('menuitem', { name: 'All', selected: true })).toBeTruthy();
  await fireEvent.press(view.getByRole('menuitem', { name: 'Done' }));
  expect(onSelectStatus).toHaveBeenCalledWith('completed');
  expect(view.queryByTestId(/^board-filters-/)).toBeNull();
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

it('clears the selected status by selecting it again', async () => {
  const onSelectStatus = jest.fn();
  const view = await renderFilters({ onSelectStatus, selectedStatus: 'completed' });

  await fireEvent.press(view.getByRole('button', { name: 'Filters' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Status: Done' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Done', selected: true }));
  expect(onSelectStatus).toHaveBeenCalledWith(null);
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
