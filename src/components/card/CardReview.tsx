import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';
import { MessageSquareText, Smile } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import StarRating, {
  StarIcon as RatingStarIcon,
  type StarIconProps,
} from 'react-native-star-rating-widget';

type CardReviewProps = {
  rating: number | null;
  comments: string;
  onRatingChange: (rating: number) => void;
  onCommentsChange: (comments: string) => void;
  compact?: boolean;
};

export function FilledRatingStar({ type, ...props }: StarIconProps) {
  return <RatingStarIcon {...props} type={type === 'empty' ? 'full' : type} />;
}

export function CardReview({
  rating: reviewRating,
  comments: reviewComments,
  onRatingChange: setReviewRating,
  onCommentsChange: setReviewComments,
  compact = false,
}: CardReviewProps) {
  const { colors: themeColors } = useAppTheme();
  useLocalization();

  const [selectedRating, setSelectedRating] = useState(reviewRating ?? 0);
  const handleRatingChange = useCallback((value: number) => setSelectedRating(value), []);
  const handleRatingEnd = useCallback(
    (value: number) => {
      setSelectedRating(value);
      setReviewRating(value);
    },
    [setReviewRating]
  );

  return (
    <>
      <View
        className={compact ? 'gap-4 pt-4' : 'px-6 pt-6 pb-6 border-b border-theme-raised gap-6'}
      >
        {!compact && (
          <View className="flex-row items-center gap-2">
            <Smile size={16} color={themeColors.body} />
            <Text className="font-sans-semibold text-sm tracking-wider uppercase text-theme-heading">
              <LocalizedText>My review</LocalizedText>
            </Text>
          </View>
        )}

        <StarRating
          testID="card-review-rating"
          rating={selectedRating}
          onChange={handleRatingChange}
          onRatingEnd={handleRatingEnd}
          maxStars={5}
          step="half"
          starSize={36}
          color={themeColors.foreground}
          emptyColor={themeColors.border}
          StarIconComponent={FilledRatingStar}
          animationConfig={{ scale: 1.05, duration: 100, delay: 1 }}
          starStyle={{ marginHorizontal: 0 }}
          starContainerStyle={{ alignSelf: 'flex-start', minHeight: 48, columnGap: 8 }}
          accessibilityLabel={translate('%{rating} out of 5 stars', { rating: '%value%' })}
        />
      </View>

      <View
        className={compact ? 'gap-3 pt-3' : 'px-6 pt-6 pb-6 border-b border-theme-raised gap-4'}
      >
        {!compact && (
          <View className="flex-row items-center gap-2">
            <MessageSquareText size={16} color={themeColors.body} />
            <Text className="font-sans-semibold text-sm tracking-wider uppercase text-theme-heading">
              <LocalizedText>Written review</LocalizedText>
            </Text>
          </View>
        )}
        <TextInput
          value={reviewComments}
          onChangeText={setReviewComments}
          multiline
          placeholder={translate('What is your opinion on this?')}
          placeholderTextColor={themeColors.muted}
          textAlignVertical="top"
          className="min-h-24 font-sans text-base text-theme-foreground"
          style={{ padding: 0, backgroundColor: 'transparent' }}
          underlineColorAndroid="transparent"
        />
      </View>
    </>
  );
}
