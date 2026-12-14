import { useAppTheme } from '@/lib/theme';
import { formatDuration } from '@/lib/music/itunes';
import { decodeHTML } from 'entities';
import { BookOpen } from '@keyline-icons/react-native/icons/book-open';
import { Calendar } from '@keyline-icons/react-native/icons/calendar';
import { CalendarCheck } from '@keyline-icons/react-native/icons/calendar-check';
import { Clapperboard } from '@keyline-icons/react-native/icons/clapperboard';
import { Clock } from '@keyline-icons/react-native/icons/clock';
import { Disc } from '@keyline-icons/react-native/icons/disc';
import { EighthNote } from '@keyline-icons/react-native/icons/eighth-note';
import { FileText } from '@keyline-icons/react-native/icons/file-text';
import { Gamepad } from '@keyline-icons/react-native/icons/gamepad';
import { Info } from '@keyline-icons/react-native/icons/info';
import { Joystick } from '@keyline-icons/react-native/icons/joystick';
import { ScanBarcode } from '@keyline-icons/react-native/icons/scan-barcode';
import { SquareCheck } from '@keyline-icons/react-native/icons/square-check';
import { Star } from '@keyline-icons/react-native/icons/star';
import { User } from '@keyline-icons/react-native/icons/user';
import { Users } from '@keyline-icons/react-native/icons/users';
import { Text, View } from 'react-native';

import { cleanRawgDescription } from '@/lib/games/rawg';
import type { LibraryItem } from '@/lib/library/types';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

function formatDateAdded(isoDate: string, locale: string): string {
  try {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = bytes / 1024;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

export function CardInfo({ item }: { item: LibraryItem }) {
  const { colors: themeColors } = useAppTheme();
  const { language } = useLocalization();
  const locale = language === 'pt' ? 'pt-BR' : 'en-US';
  const gameInfo =
    item.type === 'game'
      ? {
          description: cleanRawgDescription(item.description || ''),
          released: item.released,
          platforms: item.platforms,
          genres: item.genres,
          rating: item.rating,
          metacritic: item.metacritic,
          developers: item.developers,
          publishers: item.publishers,
        }
      : null;

  return (
    <View className="py-6 px-6 gap-4">
      <View className="flex-row items-center gap-2">
        <Info size={14} color={themeColors.gray11} strokeWidth={2} />
        <Text className="font-sans-semibold text-sm tracking-wider uppercase text-gray11">
          <LocalizedText>Info</LocalizedText>
        </Text>
      </View>

      <View className="flex-row items-center gap-2.5">
        <Calendar size={16} color={themeColors.gray9} />
        <Text className="font-sans text-base text-gray9">
          {translate('Added %{date}', {
            date: formatDateAdded(item.createdAt, locale),
          })}
        </Text>
      </View>

      {item.type === 'pdf' && item.originalFileName && (
        <View className="flex-row items-center gap-2.5">
          <FileText size={16} color={themeColors.gray9} />
          <Text className="flex-1 font-sans text-base text-gray9" numberOfLines={2}>
            {item.originalFileName}
          </Text>
        </View>
      )}
      {item.type === 'pdf' && typeof item.fileSize === 'number' && item.fileSize > 0 && (
        <View className="flex-row items-center gap-2.5">
          <Info size={16} color={themeColors.gray9} />
          <Text className="font-sans text-base text-gray9">{formatFileSize(item.fileSize)}</Text>
        </View>
      )}

      {item.type === 'movie' && (
        <>
          {Boolean(item.releaseDate) && (
            <View className="flex-row items-center gap-2.5">
              <CalendarCheck size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                <LocalizedText>Released </LocalizedText>
                {item.releaseDate}
              </Text>
            </View>
          )}
          {Boolean(item.director) && (
            <View className="flex-row items-center gap-2.5">
              <User size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {decodeHTML(item.director || '')}
              </Text>
            </View>
          )}
          {Boolean(item.runtime) && (
            <View className="flex-row items-center gap-2.5">
              <Clock size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {item.runtime} <LocalizedText>min</LocalizedText>
              </Text>
            </View>
          )}
          {typeof item.voteAverage === 'number' && item.voteAverage > 0 && (
            <View className="flex-row items-center gap-2.5">
              <Star size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {item.voteAverage.toFixed(1)} <LocalizedText>/ 10</LocalizedText>
              </Text>
            </View>
          )}
          {Boolean(item.genres && item.genres.length > 0) && (
            <View className="flex-row items-center gap-2.5">
              <Clapperboard size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {item.genres?.map(decodeHTML).join(', ')}
              </Text>
            </View>
          )}
        </>
      )}

      {item.type === 'tvshow' && (
        <>
          {Boolean(item.firstAirDate) && (
            <View className="flex-row items-center gap-2.5">
              <CalendarCheck size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                <LocalizedText>First aired </LocalizedText>
                {item.firstAirDate}
              </Text>
            </View>
          )}
          {typeof item.voteAverage === 'number' && item.voteAverage > 0 && (
            <View className="flex-row items-center gap-2.5">
              <Star size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {item.voteAverage.toFixed(1)} <LocalizedText>/ 10</LocalizedText>
              </Text>
            </View>
          )}
          {!!item.genres?.length && (
            <View className="flex-row items-center gap-2.5">
              <Clapperboard size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">{item.genres.join(', ')}</Text>
            </View>
          )}
        </>
      )}

      {item.type === 'music' && (
        <>
          {item.musicKind === 'album' && (
            <View className="flex-row items-center gap-2.5">
              <Disc size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                <LocalizedText>Album</LocalizedText>
              </Text>
            </View>
          )}
          {item.album && (
            <View className="flex-row items-center gap-2.5">
              <Disc size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">{decodeHTML(item.album)}</Text>
            </View>
          )}
          {item.genre && (
            <View className="flex-row items-center gap-2.5">
              <EighthNote size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">{decodeHTML(item.genre)}</Text>
            </View>
          )}
          {Boolean(item.durationMs) && (
            <View className="flex-row items-center gap-2.5">
              <Clock size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {formatDuration(item.durationMs)}
              </Text>
            </View>
          )}
        </>
      )}

      {item.type === 'game' && (
        <>
          {gameInfo?.released && (
            <View className="flex-row items-center gap-2.5">
              <CalendarCheck size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                <LocalizedText>Released </LocalizedText>
                {formatDateAdded(gameInfo.released, locale)}
              </Text>
            </View>
          )}
          {!!gameInfo?.rating && gameInfo.rating > 0 && (
            <View className="flex-row items-center gap-2.5">
              <Star size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {gameInfo.rating.toFixed(1)} <LocalizedText>/ 5</LocalizedText>
              </Text>
            </View>
          )}
          {!!gameInfo?.metacritic && gameInfo.metacritic > 0 && (
            <View className="flex-row items-center gap-2.5">
              <Star size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {gameInfo.metacritic} <LocalizedText>/ 100</LocalizedText>
              </Text>
            </View>
          )}
          {!!gameInfo?.platforms?.length && (
            <View className="flex-row items-center gap-2.5">
              <Gamepad size={16} color={themeColors.gray9} />
              <Text className="flex-1 font-sans text-base text-gray9">
                {gameInfo.platforms.join(', ')}
              </Text>
            </View>
          )}
          {!!gameInfo?.genres?.length && (
            <View className="flex-row items-center gap-2.5">
              <Joystick size={16} color={themeColors.gray9} />
              <Text className="flex-1 font-sans text-base text-gray9">
                {gameInfo.genres.map(decodeHTML).join(', ')}
              </Text>
            </View>
          )}
          {!!gameInfo?.developers?.length && (
            <View className="flex-row items-center gap-2.5">
              <Users size={16} color={themeColors.gray9} />
              <Text className="flex-1 font-sans text-base text-gray9">
                {gameInfo.developers.map(decodeHTML).join(', ')}
              </Text>
            </View>
          )}
          {!!gameInfo?.publishers?.length && (
            <View className="flex-row items-center gap-2.5">
              <SquareCheck size={16} color={themeColors.gray9} />
              <Text className="flex-1 font-sans text-base text-gray9">
                {gameInfo.publishers.map(decodeHTML).join(', ')}
              </Text>
            </View>
          )}
        </>
      )}

      {item.type === 'book' && (
        <>
          <View className="flex-row items-center gap-2.5">
            <ScanBarcode size={16} color={themeColors.gray9} />
            <Text className="font-sans text-base text-gray9">
              <LocalizedText>ISBN </LocalizedText>
              {item.isbn}
            </Text>
          </View>
          {item.authors && item.authors.length > 0 && (
            <View className="flex-row items-center gap-2.5">
              <User size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">{item.authors.join(', ')}</Text>
            </View>
          )}
          {item.publisher && (
            <View className="flex-row items-center gap-2.5">
              <SquareCheck size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">{item.publisher}</Text>
            </View>
          )}
          {item.pageCount && (
            <View className="flex-row items-center gap-2.5">
              <BookOpen size={16} color={themeColors.gray9} />
              <Text className="font-sans text-base text-gray9">
                {item.pageCount} <LocalizedText>pages</LocalizedText>
              </Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}
