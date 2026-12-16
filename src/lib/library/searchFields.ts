import type { LibraryItem } from './types';

export type ItemSearchFields = {
  title: string | null;
  text: string | null;
  note: string | null;
  url: string | null;
  tags: string[];
};

/**
 * The searchable fields of a card: what the SQLite index stores and what the
 * typo-tolerant search scans. Kept in one place so both always agree.
 */
export function getItemSearchFields(item: LibraryItem): ItemSearchFields {
  const title =
    'title' in item && typeof item.title === 'string'
      ? item.title
      : 'siteTitle' in item && typeof item.siteTitle === 'string'
        ? item.siteTitle
        : 'author' in item && typeof item.author === 'string'
          ? item.author
          : null;

  let text: string | null = null;
  if ('text' in item && typeof item.text === 'string') {
    text = item.text;
  } else if (item.type === 'book') {
    const parts: string[] = [];
    if (item.authors?.length) parts.push(item.authors.join(', '));
    if (item.isbn) parts.push(item.isbn);
    if (item.description) parts.push(item.description);
    if (item.publisher) parts.push(item.publisher);
    text = parts.length > 0 ? parts.join(' · ') : null;
  } else if (item.type === 'music') {
    const parts: string[] = [];
    if (item.artist) parts.push(item.artist);
    if (item.album) parts.push(item.album);
    if (item.genre) parts.push(item.genre);
    text = parts.length > 0 ? parts.join(' · ') : null;
  } else if (item.type === 'movie') {
    const parts: string[] = [];
    if (item.director) parts.push(`Direção: ${item.director}`);
    if (item.genres?.length) parts.push(item.genres.join(', '));
    if (item.releaseYear) parts.push(item.releaseYear);
    if (item.overview) parts.push(item.overview);
    text = parts.length > 0 ? parts.join(' · ') : null;
  } else if (item.type === 'tvshow') {
    const parts: string[] = [];
    if (item.genres?.length) parts.push(item.genres.join(', '));
    if (item.releaseYear) parts.push(item.releaseYear);
    if (item.overview) parts.push(item.overview);
    text = parts.length > 0 ? parts.join(' · ') : null;
  } else if (item.type === 'game') {
    const parts: string[] = [];
    if (item.platforms?.length) parts.push(item.platforms.join(', '));
    if (item.genres?.length) parts.push(item.genres.join(', '));
    if (item.releaseYear) parts.push(item.releaseYear);
    if (item.developers?.length) parts.push(item.developers.join(', '));
    if (item.description) parts.push(item.description);
    text = parts.length > 0 ? parts.join(' · ') : null;
  } else if ('description' in item && typeof item.description === 'string') {
    text = item.description;
  } else if ('subreddit' in item && typeof item.subreddit === 'string') {
    text = item.subreddit;
  }

  const note = 'note' in item && typeof item.note === 'string' ? item.note : null;
  const url =
    'url' in item && typeof item.url === 'string'
      ? item.url
      : item.type === 'music'
        ? item.externalUrl || item.previewUrl || null
        : item.type === 'game'
          ? item.website || null
          : null;
  const tags = Array.isArray(item.tags) ? item.tags : [];
  return { title, text, note, url, tags };
}
