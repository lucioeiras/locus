import { useFocusEffect } from 'expo-router';
import {
  Archive,
  ArrowLeft,
  AudioLines,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  CircleCheck,
  Clapperboard,
  Clock,
  Eraser,
  FileText,
  Gamepad2,
  ImageIcon,
  LinkIcon,
  ListFilter,
  Music2,
  Newspaper,
  Quote,
  SquarePen,
  Tags,
  Tv,
  Video,
} from 'lucide-react-native';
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

import { Button } from '@/components/Button';
import { DROPDOWN_ROW_CLASS, DropdownPanel } from '@/components/menus/DropdownPanel';
import { translate, useLocalization } from '@/lib/i18n';
import { CARD_TYPE_LABELS } from '@/lib/library/activity';
import { ITEM_TYPES, type LibraryItemType, type MediaProgressStatus } from '@/lib/library/types';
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
  music: Music2,
  movie: Clapperboard,
  tvshow: Tv,
  game: Gamepad2,
} satisfies Record<LibraryItemType, ComponentType<{ size?: number; color?: string }>>;

const STATUS_OPTIONS = [
  ['want', 'Want to', Bookmark],
  ['in-progress', 'In progress', Clock],
  ['completed', 'Done', CircleCheck],
] as const satisfies readonly (readonly [
  MediaProgressStatus,
  string,
  ComponentType<{ size?: number; color?: string }>,
])[];

type FilterPage = 'main' | 'status' | 'type';
type FilterIcon = ComponentType<{ size?: number; color?: string }>;

const TYPE_OPTIONS = ITEM_TYPES.map((type) => ({
  value: type,
  label: CARD_TYPE_LABELS[type],
  icon: CARD_TYPE_ICONS[type],
}));
const PROGRESS_OPTIONS = STATUS_OPTIONS.map(([value, label, icon]) => ({ value, label, icon }));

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
  selectedType,
  onSelectType,
  selectedStatus,
  onSelectStatus,
  showArchived,
  onToggleArchived,
  canClear,
  onClear,
}: {
  top: number;
  selectedType: LibraryItemType | null;
  onSelectType: (type: LibraryItemType | null) => void;
  selectedStatus: MediaProgressStatus | null;
  onSelectStatus: (status: MediaProgressStatus | null) => void;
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
  const hasActiveFilter = selectedType !== null || selectedStatus !== null || showArchived;
  const close = () => setPage(null);
  const panelTop = top + BOARD_FILTER_HEADER_HEIGHT;
  const statusLabel =
    selectedStatus === 'abandoned'
      ? 'Abandoned'
      : (PROGRESS_OPTIONS.find(({ value }) => value === selectedStatus)?.label ?? 'All');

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
        <Button
          testID="board-filter-button"
          accessibilityLabel={translate('Filters')}
          expanded={isOpen}
          selected={hasActiveFilter}
          selectedColor={colors.gray13}
          size="small"
          icon={<ListFilter size={20} />}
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
            page === 'main' ? 'Filters' : page === 'status' ? 'Status' : 'Type'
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
                  label={translate('Status')}
                  detail={translate(statusLabel)}
                  icon={ListFilter}
                  opensSubmenu
                  onPress={() => setPage('status')}
                />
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
                <View className="mx-4 my-1 h-px bg-gray4" />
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
                {page === 'status' ? (
                  <FilterOptions
                    options={PROGRESS_OPTIONS}
                    selected={selectedStatus}
                    onSelect={(value) => {
                      onSelectStatus(value);
                      close();
                    }}
                  />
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
