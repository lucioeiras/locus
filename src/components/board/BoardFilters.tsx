import { useFocusEffect } from 'expo-router';
import { Archive } from '@keyline-icons/react-native/icons/archive';
import { ArrowLeft } from '@keyline-icons/react-native/icons/arrow-left';
import { AudioLines } from '@keyline-icons/react-native/icons/audio-lines';
import { BookOpen } from '@keyline-icons/react-native/icons/book-open';
import { CalendarDays } from '@keyline-icons/react-native/icons/calendar-days';
import { Check } from '@keyline-icons/react-native/icons/check';
import { ChevronRight } from '@keyline-icons/react-native/icons/chevron-right';
import { Clapperboard } from '@keyline-icons/react-native/icons/clapperboard';
import { EighthNote } from '@keyline-icons/react-native/icons/eighth-note';
import { Eraser } from '@keyline-icons/react-native/icons/eraser';
import { FileText } from '@keyline-icons/react-native/icons/file-text';
import { Gamepad } from '@keyline-icons/react-native/icons/gamepad';
import { ImageIcon } from '@keyline-icons/react-native/icons/image';
import { LinkIcon } from '@keyline-icons/react-native/icons/link';
import { ListFilter } from '@keyline-icons/react-native/icons/list-filter';
import { Newspaper } from '@keyline-icons/react-native/icons/newspaper';
import { Quote } from '@keyline-icons/react-native/icons/quote';
import { SquarePen } from '@keyline-icons/react-native/icons/square-pen';
import { Tags } from '@keyline-icons/react-native/icons/tags';
import { Tv } from '@keyline-icons/react-native/icons/tv';
import { Video } from '@keyline-icons/react-native/icons/video';
import {
  RedditLogoIcon,
  TiktokLogoIcon,
  TwitterLogoIcon,
  YoutubeLogoIcon,
} from 'phosphor-react-native';
import { useCallback, useEffect, useState, type ComponentType } from 'react';
import {
  BackHandler,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { GlassIconButton } from '@/components/GlassIconButton';
import { DROPDOWN_ROW_CLASS, DropdownPanel } from '@/components/menus/DropdownPanel';
import { translate, useLocalization } from '@/lib/i18n';
import { CARD_TYPE_LABELS } from '@/lib/library/activity';
import { DATE_GROUPINGS, type DateGrouping } from '@/lib/library/dateGrouping';
import { ITEM_TYPES, type LibraryItemType } from '@/lib/library/types';
import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';

export const BOARD_FILTER_HEADER_HEIGHT = 50;

const CARD_TYPE_ICONS = {
  note: SquarePen,
  quote: Quote,
  image: ImageIcon,
  pdf: FileText,
  video: Video,
  audio: AudioLines,
  link: LinkIcon,
  article: Newspaper,
  youtube: YoutubeLogoIcon,
  tiktok: TiktokLogoIcon,
  tweet: TwitterLogoIcon,
  reddit: RedditLogoIcon,
  book: BookOpen,
  music: EighthNote,
  movie: Clapperboard,
  tvshow: Tv,
  game: Gamepad,
} satisfies Record<LibraryItemType, ComponentType<{ size?: number; color?: string }>>;

type FilterPage = 'main' | 'grouping' | 'type';
const DATE_GROUPING_LABELS: Record<DateGrouping, string> = {
  none: "Don't group",
  day: 'Day',
  week: 'Week',
  month: 'Month',
  year: 'Year',
};

function FilterDivider() {
  return <View testID="board-filters-divider" className="mx-4 my-1 h-px bg-gray4" />;
}

type FilterIcon = ComponentType<{ size?: number; color?: string }>;

const TYPE_OPTIONS = ITEM_TYPES.map((type) => ({
  value: type,
  label: CARD_TYPE_LABELS[type],
  icon: CARD_TYPE_ICONS[type],
}));

function FilterRow({
  label,
  detail,
  icon: Icon,
  selected,
  disabled,
  opensSubmenu,
  onPress,
}: {
  label: string;
  detail?: string;
  icon?: FilterIcon;
  selected?: boolean;
  disabled?: boolean;
  opensSubmenu?: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={
        detail ? translate('%{label}: %{value}', { label, value: detail }) : label
      }
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      className={`${DROPDOWN_ROW_CLASS} gap-2 disabled:opacity-50`}
      style={selected ? { backgroundColor: colorWithAlpha(colors.gray13, '1F') } : undefined}
      onPress={onPress}
    >
      {Icon && <Icon size={17} color={colors.gray13} />}
      <Text numberOfLines={1} className="flex-1 font-sans-medium text-base text-gray11">
        {label}
      </Text>
      {detail && (
        <Text numberOfLines={1} className="max-w-[48%] shrink font-sans text-sm text-gray9">
          {detail}
        </Text>
      )}
      {opensSubmenu ? (
        <ChevronRight size={16} color={colors.gray9} />
      ) : (
        selected && <Check size={16} color={colors.gray13} />
      )}
    </Pressable>
  );
}

function FilterOptions<T extends string>({
  options,
  selected,
  onSelect,
}: {
  options: { value: T; label: string; icon: FilterIcon }[];
  selected: T | null;
  onSelect: (value: T | null) => void;
}) {
  return (
    <>
      <FilterRow
        label={translate('All')}
        selected={selected === null}
        onPress={() => onSelect(null)}
      />
      {options.map(({ value, label, icon }) => (
        <FilterRow
          key={value}
          label={translate(label)}
          icon={icon}
          selected={selected === value}
          onPress={() => onSelect(selected === value ? null : value)}
        />
      ))}
    </>
  );
}

export function BoardFilters({
  top,
  dateGrouping,
  onSelectDateGrouping,
  selectedType,
  onSelectType,
  showArchived,
  onToggleArchived,
  canClear,
  onClear,
}: {
  top: number;
  dateGrouping: DateGrouping;
  onSelectDateGrouping: (value: DateGrouping) => void;
  selectedType: LibraryItemType | null;
  onSelectType: (type: LibraryItemType | null) => void;
  showArchived: boolean;
  onToggleArchived: () => void;
  canClear: boolean;
  onClear: () => void;
}) {
  const { colors } = useAppTheme();
  useLocalization();
  const { height, width } = useWindowDimensions();
  const [page, setPage] = useState<FilterPage | null>(null);
  const isOpen = page !== null;
  const hasActiveFilter = selectedType !== null || showArchived;
  const close = () => setPage(null);
  const panelTop = top + BOARD_FILTER_HEADER_HEIGHT;

  useFocusEffect(useCallback(() => () => setPage(null), []));
  useEffect(() => {
    if (!isOpen) return;
    if (Platform.OS === 'web') {
      const handleEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') setPage(null);
      };
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setPage(null);
      return true;
    });
    return () => back.remove();
  }, [isOpen]);

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {isOpen && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={translate('Close filters')}
          onPress={close}
          onAccessibilityEscape={close}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View className="absolute right-4" style={{ top }}>
        <GlassIconButton
          testID="board-filter-button"
          accessibilityLabel={translate('Filters')}
          expanded={isOpen}
          selected={hasActiveFilter}
          tintColor={hasActiveFilter ? colors.gray13 : undefined}
          size={44}
          icon={<ListFilter size={20} color={hasActiveFilter ? colors.gray2 : colors.gray13} />}
          onPress={() => {
            if (isOpen) {
              close();
            } else {
              Keyboard.dismiss();
              setPage('main');
            }
          }}
        />
      </View>
      {page && (
        <DropdownPanel
          testID={`board-filters-${page}`}
          accessibilityLabel={translate(
            page === 'main' ? 'Filters' : page === 'grouping' ? 'Group by date' : 'Type'
          )}
          onAccessibilityEscape={close}
          className="absolute right-4"
          style={{ top: panelTop, width: Math.min(280, width - 32) }}
        >
          <ScrollView
            key={page}
            contentContainerClassName="p-2.5"
            style={{ maxHeight: Math.max(0, Math.min(320, height - panelTop - 16)) }}
            keyboardShouldPersistTaps="always"
          >
            {page === 'main' ? (
              <>
                <FilterRow
                  label={translate('Group by date')}
                  detail={translate(DATE_GROUPING_LABELS[dateGrouping])}
                  icon={CalendarDays}
                  opensSubmenu
                  onPress={() => setPage('grouping')}
                />
                <FilterDivider />
                <FilterRow
                  label={translate('Type')}
                  detail={translate(selectedType ? CARD_TYPE_LABELS[selectedType] : 'All')}
                  icon={Tags}
                  opensSubmenu
                  onPress={() => setPage('type')}
                />
                <FilterRow
                  label={translate('Archived')}
                  icon={Archive}
                  selected={showArchived}
                  onPress={() => {
                    onToggleArchived();
                    close();
                  }}
                />
                <FilterDivider />
                <FilterRow
                  label={translate('Clear filters')}
                  icon={Eraser}
                  disabled={!canClear}
                  onPress={() => {
                    onClear();
                    close();
                  }}
                />
              </>
            ) : (
              <>
                <FilterRow
                  label={translate('Back to filters')}
                  icon={ArrowLeft}
                  onPress={() => setPage('main')}
                />
                {page === 'grouping' ? (
                  DATE_GROUPINGS.map((value) => (
                    <FilterRow
                      key={value}
                      label={translate(DATE_GROUPING_LABELS[value])}
                      selected={dateGrouping === value}
                      onPress={() => {
                        onSelectDateGrouping(value);
                        close();
                      }}
                    />
                  ))
                ) : (
                  <FilterOptions
                    options={TYPE_OPTIONS}
                    selected={selectedType}
                    onSelect={(value) => {
                      onSelectType(value);
                      close();
                    }}
                  />
                )}
              </>
            )}
          </ScrollView>
        </DropdownPanel>
      )}
    </View>
  );
}
