import { BlurView } from 'expo-blur';
import { Pressable, View } from 'react-native';
import { Eraser } from 'lucide-react-native';
import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
import { translate } from '@/lib/i18n';
import { HIGHLIGHT_COLORS, HIGHLIGHT_SWATCHES, type HighlightColor } from '@/lib/articleHighlights';

const COLOR_LABELS: Record<HighlightColor, string> = {
  yellow: 'Yellow',
  orange: 'Orange',
  red: 'Red',
  pink: 'Pink',
  purple: 'Purple',
  blue: 'Blue',
  teal: 'Teal',
  green: 'Green',
};

/** Swatches stay pastel in both themes, so the selection ring is always dark. */
const RING_COLOR = '#1F2328';

type Props = {
  selected: HighlightColor | null;
  onSelect: (color: HighlightColor) => void;
  onRemove?: () => void;
};

/** Floating pill with marker-pen colors, as in Reading Mode's highlight action. */
export function HighlightColorPill({ selected, onSelect, onRemove }: Props) {
  const { colors, isDark } = useAppTheme();
  return (
    <View
      accessibilityLabel={translate('Highlight colors')}
      className="flex-row items-center gap-2 self-center overflow-hidden rounded-full p-2"
      style={{ backgroundColor: colorWithAlpha(colors.gray3, 'CC') }}
    >
      <BlurView
        intensity={60}
        tint={isDark ? 'dark' : 'light'}
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
      />
      {HIGHLIGHT_COLORS.map((color) => {
        const isSelected = selected === color;
        return (
          <Pressable
            key={color}
            accessibilityRole="button"
            accessibilityLabel={translate(COLOR_LABELS[color])}
            accessibilityState={{ selected: isSelected }}
            hitSlop={4}
            onPress={() => onSelect(color)}
            className="h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: HIGHLIGHT_SWATCHES[color].light }}
          >
            {isSelected && (
              <View
                className="h-5 w-5 rounded-full"
                style={{ borderWidth: 2.5, borderColor: RING_COLOR }}
              />
            )}
          </Pressable>
        );
      })}
      {onRemove && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={translate('Remove highlight')}
          hitSlop={4}
          onPress={onRemove}
          className="h-9 w-9 items-center justify-center rounded-full"
        >
          <Eraser size={20} color={colors.gray13} />
        </Pressable>
      )}
    </View>
  );
}
