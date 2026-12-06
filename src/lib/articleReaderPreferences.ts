import AsyncStorage from '@react-native-async-storage/async-storage';
import { isHighlightColor, type HighlightColor } from '@/lib/articleHighlights';

export const ARTICLE_READER_PREFERENCES_KEY = '@locus_article_reader_preferences';

export type ArticleReaderPreferences = {
  fontSize: number;
  fontFamily: 'serif' | 'sans';
  lineHeight: 'compact' | 'normal' | 'wide';
  /** Last marker color used, offered first next time. */
  highlightColor: HighlightColor;
};

export const DEFAULT_ARTICLE_READER_PREFERENCES: ArticleReaderPreferences = {
  fontSize: 20,
  fontFamily: 'serif',
  lineHeight: 'normal',
  highlightColor: 'yellow',
};

const MIN_FONT_SIZE = 16;
const MAX_FONT_SIZE = 30;

export function parseArticleReaderPreferences(value: string | null): ArticleReaderPreferences {
  if (!value) return DEFAULT_ARTICLE_READER_PREFERENCES;
  try {
    const parsed = JSON.parse(value) as Partial<ArticleReaderPreferences>;
    return {
      fontSize:
        typeof parsed.fontSize === 'number' && Number.isFinite(parsed.fontSize)
          ? Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(parsed.fontSize / 2) * 2))
          : DEFAULT_ARTICLE_READER_PREFERENCES.fontSize,
      fontFamily: parsed.fontFamily === 'sans' ? 'sans' : 'serif',
      lineHeight:
        parsed.lineHeight === 'compact' || parsed.lineHeight === 'wide'
          ? parsed.lineHeight
          : 'normal',
      highlightColor: isHighlightColor(parsed.highlightColor) ? parsed.highlightColor : 'yellow',
    };
  } catch {
    return DEFAULT_ARTICLE_READER_PREFERENCES;
  }
}

export async function loadArticleReaderPreferences(): Promise<ArticleReaderPreferences> {
  try {
    return parseArticleReaderPreferences(
      await AsyncStorage.getItem(ARTICLE_READER_PREFERENCES_KEY)
    );
  } catch {
    return DEFAULT_ARTICLE_READER_PREFERENCES;
  }
}

export async function saveArticleReaderPreferences(
  preferences: ArticleReaderPreferences
): Promise<void> {
  try {
    await AsyncStorage.setItem(ARTICLE_READER_PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    // Keep the active choice for this session when storage is unavailable.
  }
}
