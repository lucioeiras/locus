import { act, fireEvent, render } from '@testing-library/react-native';

import { RestoreToast } from '@/components/menus/RestoreToast';
import { setActiveLanguage } from '@/lib/i18n/locale';

describe('RestoreToast', () => {
  afterEach(() => setActiveLanguage('en'));

  it('keeps failed recovery available past the normal undo deadline', async () => {
    jest.useFakeTimers();
    try {
      const onDismiss = jest.fn();
      const { getByRole } = await render(
        <RestoreToast visible persistent count={1} onRestore={jest.fn()} onDismiss={onDismiss} />
      );
      await act(async () => {
        jest.advanceTimersByTime(10000);
      });
      expect(onDismiss).not.toHaveBeenCalled();
      expect(getByRole('button', { name: 'Restore deleted cards' })).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('disables repeated restore presses while restoration is running', async () => {
    const onRestore = jest.fn();
    const { getByRole } = await render(
      <RestoreToast visible restoring count={1} onRestore={onRestore} onDismiss={jest.fn()} />
    );
    await fireEvent.press(getByRole('button', { name: 'Restore deleted cards' }));
    expect(onRestore).not.toHaveBeenCalled();
  });

  it('does not render while hidden', async () => {
    const { toJSON } = await render(
      <RestoreToast visible={false} count={1} onRestore={jest.fn()} onDismiss={jest.fn()} />
    );
    expect(toJSON()).toBeNull();
  });

  it.each([
    [1, 'card'],
    [2, 'cards'],
  ] as const)('uses the singular/plural form for %i', async (count, noun) => {
    const { getByText } = await render(
      <RestoreToast visible count={count} onRestore={jest.fn()} onDismiss={jest.fn()} />
    );
    expect(getByText(new RegExp(`You deleted ${count} ${noun}`))).toBeTruthy();
  });

  it('calls restore when the action is pressed', async () => {
    const onRestore = jest.fn();
    const { getByLabelText } = await render(
      <RestoreToast visible count={3} onRestore={onRestore} onDismiss={jest.fn()} />
    );

    await fireEvent.press(getByLabelText('Restore deleted cards'));
    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, 'Você excluiu 0 cartões'],
    [1, 'Você excluiu 1 cartão'],
    [2, 'Você excluiu 2 cartões'],
  ])('localizes the complete message for %i cards', async (count, message) => {
    setActiveLanguage('pt');
    const onRestore = jest.fn();
    const { getByText, getByRole } = await render(
      <RestoreToast visible count={count} onRestore={onRestore} onDismiss={jest.fn()} />
    );
    expect(getByText(message)).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Restaurar cartões excluídos' }));
    expect(onRestore).toHaveBeenCalledTimes(1);
  });
});
