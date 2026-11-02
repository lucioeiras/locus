import { render } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { TagsBox } from '@/components/TagsBox';
import { setActiveLanguage } from '@/lib/i18n/locale';

describe('TagsBox', () => {
  it('keeps the AI indicator inside the tag section alongside an editable input', async () => {
    const motion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = await render(<TagsBox tags={['manual']} generationStatus="generating" />);
    expect(view.getByText('Tags (1)')).toBeTruthy();
    expect(view.getByLabelText('Tag manual')).toBeTruthy();
    expect(view.getByRole('progressbar', { name: 'Generating tags...' })).toBeTruthy();
    expect(view.getByPlaceholderText('+ Add more')).toBeTruthy();
    expect(view.getByText('Generating tags...')).toBeTruthy();
    await view.rerender(<TagsBox tags={['manual', 'generated']} generationStatus="idle" />);
    expect(view.queryByRole('progressbar')).toBeNull();
    expect(view.getByLabelText('Tag generated')).toBeTruthy();
    motion.mockRestore();
  });
  it('renders saved folder tags with the folder identity', async () => {
    const { getByLabelText } = await render(
      <TagsBox tags={['Reading']} folderTags={['Reading']} editable={false} />
    );

    expect(getByLabelText('Folder Reading')).toBeTruthy();
    expect(() => getByLabelText('Tag Reading')).toThrow();
  });

  it('localizes its empty and additional tag placeholders', async () => {
    setActiveLanguage('pt');
    const { getByPlaceholderText, rerender } = await render(<TagsBox tags={[]} />);
    expect(getByPlaceholderText('Adicione tags aqui...')).toBeTruthy();
    await rerender(<TagsBox tags={['Leitura']} />);
    expect(getByPlaceholderText('+ Adicionar mais')).toBeTruthy();
    setActiveLanguage('en');
  });
});
