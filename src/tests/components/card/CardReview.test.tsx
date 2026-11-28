import { fireEvent, render } from '@testing-library/react-native';
import { CardReview, FilledRatingStar } from '@/components/card/CardReview';

jest.mock('lucide-react-native', () => ({
  MessageSquareText: () => null,
  Smile: () => null,
}));

jest.mock('react-native-star-rating-widget', () => ({
  __esModule: true,
  StarIcon: () => null,
  default: (props: {
    rating: number;
    onChange: (rating: number) => void;
    onRatingEnd: (rating: number) => void;
    maxStars: number;
    step: string;
    starSize: number;
    color: string;
    emptyColor: string;
  }) =>
    jest.requireActual('react').createElement(
      jest.requireActual('react-native').Pressable,
      {
        testID: 'card-review-rating',
        accessibilityRole: 'adjustable',
        accessibilityLabel: 'Set rating to three and a half stars',
        onPress: () => {
          props.onChange(3.5);
          props.onRatingEnd(3.5);
        },
      },
      jest
        .requireActual('react')
        .createElement(
          jest.requireActual('react-native').Text,
          null,
          `${props.rating}|${props.maxStars}|${props.step}|${props.starSize}|${props.color}|${props.emptyColor}`
        )
    ),
}));

describe('CardReview', () => {
  it('renders empty stars as filled gray stars', () => {
    const icon = FilledRatingStar({ index: 0, size: 36, color: '#52525b', type: 'empty' });

    expect(icon.props.type).toBe('full');
    expect(icon.props.color).toBe('#52525b');
  });

  it('updates the rating and comments', async () => {
    const onRatingChange = jest.fn();
    const onCommentsChange = jest.fn();
    const { getByLabelText, getByPlaceholderText } = await render(
      <CardReview
        rating={null}
        comments=""
        onRatingChange={onRatingChange}
        onCommentsChange={onCommentsChange}
      />
    );

    await fireEvent.press(getByLabelText('Set rating to three and a half stars'));
    await fireEvent.changeText(getByPlaceholderText('What is your opinion on this?'), 'Great');
    expect(onRatingChange).toHaveBeenCalledWith(3.5);
    expect(onCommentsChange).toHaveBeenCalledWith('Great');
  });

  it('uses half-star steps and passes the saved decimal rating to the widget', async () => {
    const { getByText } = await render(
      <CardReview
        rating={3.5}
        comments="Worth reading"
        onRatingChange={jest.fn()}
        onCommentsChange={jest.fn()}
      />
    );

    expect(getByText(/^3\.5\|5\|half\|36\|.+\|.+$/)).toBeTruthy();
    expect(getByText('My review')).toBeTruthy();
    expect(getByText('Written review')).toBeTruthy();
  });
});
