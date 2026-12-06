import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ARTICLE_READER_PREFERENCES_KEY,
  DEFAULT_ARTICLE_READER_PREFERENCES,
  loadArticleReaderPreferences,
  parseArticleReaderPreferences,
  saveArticleReaderPreferences,
} from '@/lib/articleReaderPreferences';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

beforeEach(() => AsyncStorage.clear());

it('uses the defaults for missing or invalid stored values', async () => {
  expect(parseArticleReaderPreferences(null)).toEqual(DEFAULT_ARTICLE_READER_PREFERENCES);
  expect(parseArticleReaderPreferences('{')).toEqual(DEFAULT_ARTICLE_READER_PREFERENCES);
  expect(await loadArticleReaderPreferences()).toEqual(DEFAULT_ARTICLE_READER_PREFERENCES);
});

it('saves and reloads preferences while normalizing out-of-range values', async () => {
  await saveArticleReaderPreferences({
    fontSize: 27,
    fontFamily: 'sans',
    lineHeight: 'wide',
    highlightColor: 'blue',
  });
  expect(AsyncStorage.getItem).toHaveBeenCalledWith(ARTICLE_READER_PREFERENCES_KEY);
  expect(await loadArticleReaderPreferences()).toEqual({
    fontSize: 28,
    fontFamily: 'sans',
    lineHeight: 'wide',
    highlightColor: 'blue',
  });
  expect(
    parseArticleReaderPreferences(JSON.stringify({ fontSize: 100, fontFamily: 'other' }))
  ).toEqual({
    fontSize: 30,
    fontFamily: 'serif',
    lineHeight: 'normal',
    highlightColor: 'yellow',
  });
});

it('keeps the app usable when storage fails', async () => {
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('offline storage'));
  await expect(loadArticleReaderPreferences()).resolves.toEqual(DEFAULT_ARTICLE_READER_PREFERENCES);
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('offline storage'));
  await expect(
    saveArticleReaderPreferences({
      ...DEFAULT_ARTICLE_READER_PREFERENCES,
      fontSize: 22,
      lineHeight: 'compact',
    })
  ).resolves.toBeUndefined();
});

it('keeps a valid highlight color and falls back to yellow', () => {
  expect(parseArticleReaderPreferences('{"highlightColor":"teal"}').highlightColor).toBe('teal');
  expect(parseArticleReaderPreferences('{"highlightColor":"gold"}').highlightColor).toBe('yellow');
  expect(DEFAULT_ARTICLE_READER_PREFERENCES.highlightColor).toBe('yellow');
});
