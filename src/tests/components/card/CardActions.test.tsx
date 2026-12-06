import { fireEvent, render } from '@testing-library/react-native';

import { CardActions } from '@/components/card/CardActions';
import { ITEM_TYPES, type LibraryItem } from '@/lib/library/types';

const base = {
  version: 1 as const,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
};

const makeActions = () => ({
  onDelete: jest.fn(),
  onAddToFolder: jest.fn(),
  onManageRelatedCards: jest.fn(),
  onAddSource: jest.fn(),
  onDownload: jest.fn(),
  onCopy: jest.fn(),
  onShare: jest.fn(),
  onOpenLink: jest.fn(),
  onOpenPdf: jest.fn(),
  onEditNote: jest.fn(),
  onTranscribeAudio: jest.fn(),
});

describe('CardActions', () => {
  it('renders the actions as buttons inside a single pill', async () => {
    const actions = makeActions();
    const item: LibraryItem = { ...base, id: 'note', type: 'note', text: 'Body' };
    const { getByTestId, getAllByRole } = await render(<CardActions item={item} {...actions} />);

    expect(getByTestId('card-actions-pill')).toBeTruthy();
    expect(getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
      'Delete',
      'Add to folder',
      'Manage related cards',
      'Add source',
      'Copy',
      'Edit note',
    ]);
    await fireEvent.press(getAllByRole('button')[0]);
    expect(actions.onDelete).toHaveBeenCalledTimes(1);
  });

  it.each(ITEM_TYPES)('offers related cards for %s', async (type) => {
    const actions = makeActions();
    const item = { ...base, id: type, type } as LibraryItem;
    const screen = await render(<CardActions item={item} {...actions} />);
    await fireEvent.press(screen.getByLabelText('Manage related cards'));
    expect(actions.onManageRelatedCards).toHaveBeenCalledTimes(1);
  });

  it('shows common and text-card actions', async () => {
    const actions = makeActions();
    const item: LibraryItem = { ...base, id: 'note', type: 'note', text: 'Body' };
    const { getByLabelText, queryByLabelText } = await render(
      <CardActions item={item} {...actions} />
    );

    await fireEvent.press(getByLabelText('Manage related cards'));
    expect(actions.onManageRelatedCards).toHaveBeenCalledTimes(1);
    expect(getByLabelText('Delete')).toBeTruthy();
    expect(getByLabelText('Add to folder')).toBeTruthy();
    expect(getByLabelText('Copy')).toBeTruthy();
    expect(getByLabelText('Edit note')).toBeTruthy();
    expect(queryByLabelText('Share')).toBeNull();
    expect(queryByLabelText('Open link')).toBeNull();
    await fireEvent.press(getByLabelText('Copy'));
    expect(actions.onCopy).toHaveBeenCalledTimes(1);
    await fireEvent.press(getByLabelText('Edit note'));
    expect(actions.onEditNote).toHaveBeenCalledTimes(1);
  });

  it('never shows reading or play log actions for books and games', async () => {
    const book: LibraryItem = {
      ...base,
      id: 'book',
      type: 'book',
      title: 'Book',
      isbn: '',
      authors: [],
    };
    const game: LibraryItem = { ...base, id: 'game', type: 'game', title: 'Game', cover: '' };
    const bookView = await render(<CardActions item={book} {...makeActions()} />);
    expect(bookView.queryByLabelText('Log reading')).toBeNull();
    const gameView = await render(<CardActions item={game} {...makeActions()} />);
    expect(gameView.queryByLabelText('Log play')).toBeNull();
  });

  it('adds download action for image cards', async () => {
    const actions = makeActions();
    const item: LibraryItem = { ...base, id: 'image', type: 'image', image: 'image.jpg' };
    const { getByLabelText } = await render(<CardActions item={item} {...actions} />);

    await fireEvent.press(getByLabelText('Download image'));
    await fireEvent.press(getByLabelText('Share'));
    expect(actions.onDownload).toHaveBeenCalledTimes(1);
    expect(actions.onShare).toHaveBeenCalledTimes(1);
  });

  it('shows PDF actions and opens the PDF', async () => {
    const actions = makeActions();
    const item: LibraryItem = { ...base, id: 'pdf', type: 'pdf', pdf: 'document.pdf' };
    const { getByLabelText } = await render(<CardActions item={item} {...actions} />);

    await fireEvent.press(getByLabelText('Open PDF'));
    expect(getByLabelText('Copy')).toBeTruthy();
    expect(getByLabelText('Share')).toBeTruthy();
    expect(actions.onOpenPdf).toHaveBeenCalledTimes(1);
  });

  it('shows share and open-link actions for linked cards', async () => {
    const actions = makeActions();
    const item: LibraryItem = {
      ...base,
      id: 'link',
      type: 'link',
      url: 'https://example.com',
      siteTitle: 'Example',
      description: '',
      favicon: '',
    };
    const { getByLabelText, queryByLabelText } = await render(
      <CardActions item={item} {...actions} />
    );

    await fireEvent.press(getByLabelText('Open link'));
    expect(actions.onOpenLink).toHaveBeenCalledTimes(1);
    expect(getByLabelText('Share')).toBeTruthy();
    expect(queryByLabelText('Copy')).toBeNull();
  });

  it('shows a manual transcription action for audio without a transcript', async () => {
    const actions = makeActions();
    const item: LibraryItem = { ...base, id: 'audio', type: 'audio', audio: 'audio.m4a' };
    const { getByLabelText, queryByLabelText } = await render(
      <CardActions item={item} {...actions} />
    );

    await fireEvent.press(getByLabelText('Transcribe audio'));
    expect(actions.onTranscribeAudio).toHaveBeenCalledTimes(1);

    const transcribedItem: LibraryItem = { ...item, transcript: 'A saved transcript' };
    const withTranscript = await render(<CardActions item={transcribedItem} {...actions} />);
    expect(withTranscript.queryByLabelText('Transcribe audio')).toBeNull();
    expect(queryByLabelText('Transcribe audio')).toBeTruthy();
  });
});

it('hides Copy for games while preserving Share', async () => {
  const actions = makeActions();
  const item: LibraryItem = {
    ...base,
    id: 'game',
    type: 'game',
    title: 'Game',
    cover: '',
  };
  const view = await render(<CardActions item={item} {...actions} />);
  expect(view.queryByLabelText('Copy')).toBeNull();
  await fireEvent.press(view.getByLabelText('Share'));
  expect(actions.onShare).toHaveBeenCalledTimes(1);
});
