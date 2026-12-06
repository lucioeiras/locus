import { useAppTheme } from '@/lib/theme';
import { Image as ExpoImage } from 'expo-image';
import { Tv } from 'lucide-react-native';
import { Text, View } from 'react-native';

import type { TvShowSeason } from '@/lib/library/types';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

export function TvShowSeasons({ seasons }: { seasons: TvShowSeason[] }) {
  const { colors: themeColors } = useAppTheme();
  useLocalization();

  return (
    <View className="gap-6 border-b border-gray4 px-6 py-6">
      <View className="flex-row items-center gap-2">
        <Tv size={15} color={themeColors.gray11} strokeWidth={2} />
        <Text className="font-sans-semibold text-sm uppercase tracking-wider text-gray11">
          <LocalizedText>Seasons</LocalizedText>
        </Text>
      </View>

      {seasons.length > 0 ? (
        seasons.map((season, index) => {
          const metadata = [
            season.episodeCount ? `${season.episodeCount} ${translate('episodes')}` : null,
            season.airDate ? season.airDate.slice(0, 4) : null,
          ].filter(Boolean);

          return (
            <View
              key={`${season.seasonNumber}-${season.tmdbId ?? ''}`}
              className={`flex-row gap-3 ${index > 0 ? 'border-t border-gray4 pt-4' : ''}`}
            >
              {season.poster ? (
                <ExpoImage
                  source={{ uri: season.poster }}
                  accessibilityLabel={`${season.name} poster`}
                  contentFit="cover"
                  style={{
                    width: 42,
                    height: 63,
                    borderRadius: 6,
                    backgroundColor: themeColors.gray3,
                  }}
                />
              ) : (
                <View className="h-[63px] w-[42px] rounded-md bg-gray3" />
              )}
              <View className="flex-1 justify-center gap-1">
                <Text className="font-sans-medium text-base text-gray12">{season.name}</Text>
                {metadata.length > 0 && (
                  <Text className="font-sans text-xs text-gray7">{metadata.join(' · ')}</Text>
                )}
              </View>
            </View>
          );
        })
      ) : (
        <Text className="font-sans text-sm text-gray7">
          <LocalizedText>No seasons listed by TMDB.</LocalizedText>
        </Text>
      )}
    </View>
  );
}
