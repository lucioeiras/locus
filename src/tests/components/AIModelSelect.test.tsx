import { fireEvent, render } from '@testing-library/react-native';
import { AIModelSelect } from '@/components/AIModelSelect';

it('selects a friendly model name and returns the exact API identifier', async () => {
  const onChange = jest.fn();
  const view = await render(
    <AIModelSelect provider="gemini" value="" disabled={false} onChange={onChange} />
  );
  expect(onChange).not.toHaveBeenCalled();
  await fireEvent.press(view.getByRole('button', { name: 'Select AI model' }));
  await fireEvent.press(view.getByRole('radio', { name: 'Gemini 3.5 Flash-Lite' }));
  expect(onChange).toHaveBeenCalledWith('gemini-3.5-flash-lite');
  expect(view.queryByRole('radiogroup')).toBeNull();
});
it('keeps a previously saved model outside the catalog without replacing it', async () => {
  const onChange = jest.fn();
  const view = await render(
    <AIModelSelect provider="claude" value="my-saved-model" disabled={false} onChange={onChange} />
  );
  expect(view.getByText('my-saved-model')).toBeTruthy();
  expect(onChange).not.toHaveBeenCalled();
  await fireEvent.press(view.getByRole('button', { name: 'Select AI model' }));
  expect(view.getByRole('radio', { name: 'my-saved-model' })).toBeChecked();
  expect(view.getByText('Previously saved model')).toBeTruthy();
});
it('disables model selection while preferences are loading', async () => {
  const view = await render(
    <AIModelSelect provider="openai" value="" disabled onChange={jest.fn()} />
  );
  expect(view.getByRole('button', { name: 'Select AI model' })).toBeDisabled();
  await fireEvent.press(view.getByRole('button', { name: 'Select AI model' }));
  expect(view.queryByRole('radiogroup')).toBeNull();
});
