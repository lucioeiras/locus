import { render } from '@testing-library/react-native';

import { TvShowSeasons } from '@/components/card/TvShowSeasons';

describe('TvShowSeasons', () => {
  it('lists seasons as information only, without status or review controls', async () => {
    const { getByLabelText, getByText, queryByText, queryByRole } = await render(
      <TvShowSeasons
        seasons={[
          {
            seasonNumber: 1,
            name: 'Season 1',
            poster: 'https://example.com/season-1.jpg',
            episodeCount: 10,
            airDate: '2020-05-01',
          },
          { seasonNumber: 2, name: 'Season 2' },
        ]}
      />
    );
    expect(getByLabelText('Season 1 poster')).toBeTruthy();
    expect(getByText('10 episodes · 2020')).toBeTruthy();
    expect(getByText('Season 2')).toBeTruthy();
    expect(queryByText('Want to watch')).toBeNull();
    expect(queryByText('My review')).toBeNull();
    expect(queryByRole('button')).toBeNull();
  });

  it('shows an empty message when TMDB lists no seasons', async () => {
    const { getByText } = await render(<TvShowSeasons seasons={[]} />);
    expect(getByText('No seasons listed by TMDB.')).toBeTruthy();
  });
});
