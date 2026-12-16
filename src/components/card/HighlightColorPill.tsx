import { Pressable, View } from 'react-native';
import { Eraser } from '@keyline-icons/react-native/icons/eraser';
import { useAppTheme } from '@/lib/theme';
import { translate } from '@/lib/i18n';
import { HIGHLIGHT_COLORS, HIGHLIGHT_SWATCHES, type HighlightColor } from '@/lib/articleHighlights';
import { GlassSurface } from '@/components/effects/GlassSurface';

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

const SWATCH = 30;
const GAP = 6;
const PADDING = 6;

/** Sized so all swatches plus Remove fit a 375pt-wide iPhone with 16pt margins. */
export const PILL_METRICS = {
  swatch: SWATCH,
  gap: GAP,
  padding: PADDING,
  width: (withRemove: boolean) => {
    const items = HIGHLIGHT_COLORS.length + (withRemove ? 1 : 0);
    return PADDING * 2 + items * SWATCH + (items - 1) * GAP;
  },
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
  const { colors } = useAppTheme();
  return (
    <GlassSurface
      accessibilityLabel={translate('Highlight colors')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'center',
        gap: GAP,
        padding: PADDING,
      }}
    >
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
            className="items-center justify-center rounded-full"
            style={{
              width: SWATCH,
              height: SWATCH,
              backgroundColor: HIGHLIGHT_SWATCHES[color].light,
            }}
          >
            {isSelected && (
              <View
                className="h-[18px] w-[18px] rounded-full"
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
          className="items-center justify-center rounded-full"
          style={{ width: SWATCH, height: SWATCH }}
        >
          <Eraser size={20} color={colors.gray13} />
        </Pressable>
      )}
    </GlassSurface>
  );
}
