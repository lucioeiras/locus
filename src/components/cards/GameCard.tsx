import { useAppTheme } from '@/lib/theme';
import { decodeHTML } from 'entities';
import { Image as ExpoImage } from 'expo-image';
import { cssInterop } from 'nativewind';
import { Gamepad } from '@keyline-icons/react-native/icons/gamepad';
import { Text, View } from 'react-native';

cssInterop(ExpoImage, { className: 'style' });

type GameCardProps = {
  title: string;
  cover: string;
  hideTitleAndAuthor?: boolean;
};

export const GameCard = ({ title, cover, hideTitleAndAuthor = false }: GameCardProps) => {
  const { colors: themeColors } = useAppTheme();
  return (
    <View className="w-full">
      <View
        testID="game-cover-container"
        className="w-full overflow-hidden rounded-xl bg-gray3"
        style={{ aspectRatio: 1 }}
      >
        {cover ? (
          <ExpoImage source={{ uri: cover }} className="w-full h-full" contentFit="cover" />
        ) : (
          <View className="flex-1 items-center justify-center">
            <Gamepad size={44} color={themeColors.gray7} strokeWidth={2} />
          </View>
        )}
      </View>

      {!hideTitleAndAuthor && (
        <View className="w-full my-3 gap-2">
          <Text
            className="font-sans-semibold text-sm leading-snug text-gray13 text-center"
            numberOfLines={2}
          >
            {decodeHTML(title)}
          </Text>
        </View>
      )}
    </View>
  );
};
