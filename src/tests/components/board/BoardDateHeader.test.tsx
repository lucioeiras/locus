import { render } from '@testing-library/react-native';

import { BoardDateHeader } from '@/components/board/BoardDateHeader';
import { setActiveLanguage } from '@/lib/i18n/locale';
import type { BoardDateHeader as BoardDateHeaderRow } from '@/lib/library/dateGrouping';

const header = (start: Date | null): BoardDateHeaderRow => ({
  kind: 'date-header',
  id: 'date-header:test',
  grouping: 'year',
  start,
  end: start,
});

it('shows the period as a header', async () => {
  setActiveLanguage('en');
  const view = await render(<BoardDateHeader header={header(new Date(2026, 0, 1))} />);
  expect(view.getByRole('header', { name: '2026' })).toBeTruthy();
});

it('shows the undated header in Portuguese', async () => {
  setActiveLanguage('pt');
  const view = await render(<BoardDateHeader header={header(null)} />);
  expect(view.getByText('Sem data')).toBeTruthy();
});
