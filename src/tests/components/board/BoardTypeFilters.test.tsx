import { fireEvent, render } from '@testing-library/react-native';

import { BoardTypeFilters } from '@/components/board/BoardTypeFilters';
import { setActiveLanguage } from '@/lib/i18n/locale';
import { ITEM_TYPES } from '@/lib/library/types';

beforeEach(() => {
  setActiveLanguage('en');
});

async function renderFilters(props?: Partial<React.ComponentProps<typeof BoardTypeFilters>>) {
  return render(
    <BoardTypeFilters
      selectedType={null}
      onSelect={jest.fn()}
      selectedStatus={null}
      onSelectStatus={jest.fn()}
      showArchived={false}
      onToggleArchived={jest.fn()}
      {...props}
    />
  );
}

it('starts with three compact controls and opens a status menu with an All option', async () => {
  const onSelectStatus = jest.fn();
  const onToggleArchived = jest.fn();
  const view = await renderFilters({ onSelectStatus, onToggleArchived });

  expect(view.getAllByRole('button')).toHaveLength(3);
  expect(view.getByRole('button', { name: 'Status: All' })).toBeTruthy();
  expect(view.getByRole('button', { name: 'Type: All' })).toBeTruthy();

  await fireEvent.press(view.getByRole('button', { name: 'Status: All' }));
  expect(view.getByTestId('status-dropdown')).toBeTruthy();
  await fireEvent.press(view.getByRole('menuitem', { name: 'Done' }));
  expect(onSelectStatus).toHaveBeenCalledWith('completed');

  await fireEvent.press(view.getByRole('button', { name: 'Show archived cards' }));
  expect(onToggleArchived).toHaveBeenCalledTimes(1);
});

it('lists all existing types and selects one from the type menu', async () => {
  const onSelect = jest.fn();
  const view = await renderFilters({ onSelect });
  await fireEvent.press(view.getByRole('button', { name: 'Type: All' }));

  expect(view.getAllByRole('menuitem')).toHaveLength(ITEM_TYPES.length + 1);
  await fireEvent.press(view.getByRole('menuitem', { name: 'Books' }));
  expect(onSelect).toHaveBeenCalledWith('book');
});

it('clears a selected type with All', async () => {
  const onSelect = jest.fn();
  const view = await renderFilters({ selectedType: 'book', onSelect });

  await fireEvent.press(view.getByRole('button', { name: 'Type: Books' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'All' }));
  expect(onSelect).toHaveBeenLastCalledWith(null);
});

it('clears a selected type by selecting the active type again', async () => {
  const onSelect = jest.fn();
  const view = await renderFilters({ selectedType: 'book', onSelect });

  await fireEvent.press(view.getByRole('button', { name: 'Type: Books' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Books' }));
  expect(onSelect).toHaveBeenLastCalledWith(null);
});

it('clears a selected status by selecting the active status again', async () => {
  const onSelectStatus = jest.fn();
  const view = await renderFilters({ selectedStatus: 'completed', onSelectStatus });

  await fireEvent.press(view.getByRole('button', { name: 'Status: Done' }));
  await fireEvent.press(view.getByRole('menuitem', { name: 'Done' }));
  expect(onSelectStatus).toHaveBeenCalledWith(null);
});

it('reflects active filters and archived state accessibly', async () => {
  const view = await renderFilters({
    selectedType: 'note',
    selectedStatus: 'want',
    showArchived: true,
  });

  expect(
    view.getByRole('button', { name: 'Status: Want to' }).props.accessibilityState.expanded
  ).toBe(false);
  expect(view.getByRole('button', { name: 'Type: Notes' })).toBeTruthy();
  expect(
    view.getByRole('button', { name: 'Show archived cards' }).props.accessibilityState.selected
  ).toBe(true);
});
