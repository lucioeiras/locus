import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { getItemArtwork } from '@/lib/library/organize';
import type { LibraryItem } from '@/lib/library/types';
import { translate, useLocalization } from '@/lib/i18n';

type Props = {
  title: string;
  items: LibraryItem[];
  highlighted?: boolean;
  horizontal?: boolean;
  disabled?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  onToggleHighlight?: () => void;
};

export function FolderTile({
  title,
  items,
  highlighted,
  horizontal = false,
  disabled = false,
  onPress,
  onLongPress,
  onToggleHighlight,
}: Props) {
  useLocalization();
  const artwork = items
    .map(getItemArtwork)
    .filter((value): value is string => Boolean(value))
    .slice(0, 3);

  return (
    <View
      className={`${horizontal ? 'w-[152px] flex-shrink-0' : 'w-1/2'} items-center pb-6 ${disabled ? 'opacity-40' : ''}`}
    >
      <Pressable
        onPress={disabled ? undefined : onPress}
        onLongPress={onLongPress}
        disabled={disabled && !onLongPress}
        accessibilityRole="button"
        accessibilityLabel={translate('%{title}, %{count} cards', {
          title,
          count: items.length,
        })}
        accessibilityState={{ disabled }}
        className="w-full items-center"
      >
        <View className="mb-[9px] h-[136px] w-[136px]">
          <View className="absolute left-4 top-2 h-[116px] w-[104px] -translate-x-[9px] translate-y-[5px] -rotate-[11deg] overflow-hidden rounded-[10px] border border-gray4">
            {artwork[2] && (
              <Image source={{ uri: artwork[2] }} contentFit="cover" className="h-full w-full" />
            )}
          </View>
          <View className="absolute left-4 top-2 h-[116px] w-[104px] translate-x-[9px] translate-y-[3px] rotate-[9deg] overflow-hidden rounded-[10px] border border-gray4 bg-gray3/50">
            {artwork[1] && (
              <Image source={{ uri: artwork[1] }} contentFit="cover" className="h-full w-full" />
            )}
          </View>
          <View className="absolute left-4 top-2 h-[116px] w-[104px] overflow-hidden rounded-[10px] border border-gray4 bg-gray3">
            {artwork[0] && (
              <Image source={{ uri: artwork[0] }} contentFit="cover" className="h-full w-full" />
            )}
          </View>
        </View>

        <View className="max-w-full flex-row items-center justify-center gap-1.5 px-2">
          <Text
            className="flex-shrink text-center font-sans-semibold text-sm text-gray13"
            numberOfLines={2}
          >
            {title}
          </Text>
        </View>

        <Text className="mt-[3px] font-sans text-xs text-gray9">
          {translate('%{count} %{cardLabel}', {
            count: items.length,
            cardLabel: translate(items.length === 1 ? 'card' : 'cards'),
          })}
        </Text>
      </Pressable>

      {onToggleHighlight && (
        <Pressable
          onPress={onToggleHighlight}
          accessibilityRole="button"
          accessibilityLabel={
            highlighted ? `Remove ${title} from highlights` : `Highlight ${title}`
          }
          className={`absolute right-10 top-[104px] h-9 w-9 items-center justify-center rounded-full p-1.5 ${highlighted ? ' bg-gray13' : ' bg-gray4'}`}
        >
          <Text className={`text-xl leading-tight ${highlighted ? 'text-gray2' : 'text-gray9'}`}>
            {highlighted ? '★' : '☆'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
