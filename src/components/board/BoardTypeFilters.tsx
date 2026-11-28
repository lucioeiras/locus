import { BlurView } from 'expo-blur';
import {
  Archive,
  AudioLines,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  CircleCheck,
  Clapperboard,
  Clock,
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
import { useState, type ComponentType } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { translate, useLocalization } from '@/lib/i18n';
import { CARD_TYPE_LABELS } from '@/lib/library/activity';
import { ITEM_TYPES, type LibraryItemType, type MediaProgressStatus } from '@/lib/library/types';
import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';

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

function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onSelect,
  align,
  emptyIcon: EmptyIcon,
  emptyLabel,
  selectedColor,
  open,
  onToggle,
  onClose,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: string; icon?: ComponentType<{ size?: number; color?: string }> }[];
  onSelect: (value: T | null) => void;
  align?: 'left' | 'center' | 'right';
  emptyIcon: ComponentType<{ size?: number; color?: string }>;
  emptyLabel: string;
  selectedColor: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const { colors: themeColors, isDark } = useAppTheme();
  const selected = options.find((option) => option.value === value);
  const TriggerIcon = selected?.icon ?? EmptyIcon;
  const triggerLabel = selected?.label ?? emptyLabel;
  const foreground = selected ? selectedColor : themeColors.foreground;

  return (
    <View
      className="relative flex-1"
      style={{
        zIndex: open ? 30 : 0,
        shadowColor: themeColors.foreground,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0,
        shadowRadius: 8,
        elevation: 6,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={translate('%{label}: %{value}', {
          label: translate(label),
          value: translate(triggerLabel),
        })}
        accessibilityState={{ expanded: open, selected: Boolean(selected) }}
        onPress={onToggle}
        onAccessibilityEscape={onClose}
        className="h-9 flex-1 flex-row items-center justify-center gap-1.5 overflow-hidden rounded-2xl border border-theme-raised px-2 active:opacity-80"
        style={
          selected
            ? {
                backgroundColor: colorWithAlpha(selectedColor, '1F'),
                borderColor: colorWithAlpha(selectedColor, '66'),
              }
            : undefined
        }
      >
        {!selected && (
          <>
            <BlurView
              intensity={48}
              tint={isDark ? 'dark' : 'light'}
              pointerEvents="none"
              style={{ position: 'absolute', inset: 0 }}
            />
            <View
              pointerEvents="none"
              className="absolute inset-0 rounded-2xl bg-theme-canvas/20"
            />
          </>
        )}
        <TriggerIcon size={16} color={foreground} />
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          className="min-w-0 font-sans-medium text-sm text-theme-heading"
          style={{ color: foreground, flexShrink: 1, maxWidth: '68%', textAlign: 'center' }}
        >
          {translate(triggerLabel)}
        </Text>
        <ChevronDown size={14} color={foreground} />
      </Pressable>
      {open && (
        <View
          testID={`${label.toLowerCase()}-dropdown`}
          accessibilityRole="menu"
          onAccessibilityEscape={onClose}
          className="absolute top-full mt-2 w-[280px] overflow-hidden rounded-[26px] border border-theme-raised"
          style={{
            ...(align === 'right'
              ? { right: 0 }
              : align === 'center'
                ? { left: '50%', transform: [{ translateX: -140 }] }
                : { left: 0 }),
            zIndex: 30,
            elevation: 10,
            shadowColor: '#000000',
            shadowOpacity: 0.12,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: 12 },
            backgroundColor: colorWithAlpha(themeColors.surface, isDark ? 'B3' : 'A6'),
          }}
        >
          <BlurView
            intensity={88}
            tint={isDark ? 'dark' : 'light'}
            pointerEvents="none"
            style={{ position: 'absolute', inset: 0 }}
          />
          <ScrollView
            contentContainerClassName="p-2.5"
            style={{ maxHeight: 320 }}
            nestedScrollEnabled
            keyboardShouldPersistTaps="always"
          >
            {[{ value: '' as T, label: 'All', icon: undefined }, ...options].map((option) => {
              const optionSelected = option.value === (value ?? '');
              const Icon = option.icon;
              return (
                <Pressable
                  key={option.value || 'all'}
                  accessibilityRole="menuitem"
                  accessibilityLabel={translate(option.label)}
                  accessibilityState={{ selected: optionSelected }}
                  className="min-h-12 flex-row items-center justify-between gap-3 rounded-2xl px-4 py-3 active:bg-theme-raised"
                  style={
                    optionSelected
                      ? {
                          backgroundColor: colorWithAlpha(selectedColor, '1F'),
                        }
                      : undefined
                  }
                  onPress={() => {
                    onSelect(option.value ? (option.value as T) : null);
                    onClose();
                  }}
                >
                  <View className="flex-row items-center gap-2">
                    {Icon && (
                      <Icon
                        size={17}
                        color={optionSelected ? selectedColor : themeColors.foreground}
                      />
                    )}
                    <Text
                      className="font-sans-medium text-base text-theme-heading"
                      style={optionSelected ? { color: selectedColor } : undefined}
                    >
                      {translate(option.label)}
                    </Text>
                  </View>
                  {optionSelected && <Check size={16} color={selectedColor} />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export function BoardTypeFilters({
  selectedType,
  onSelect,
  selectedStatus,
  onSelectStatus,
  showArchived,
  onToggleArchived,
}: {
  selectedType: LibraryItemType | null;
  onSelect: (type: LibraryItemType | null) => void;
  selectedStatus: MediaProgressStatus | null;
  onSelectStatus: (status: MediaProgressStatus | null) => void;
  showArchived: boolean;
  onToggleArchived: () => void;
}) {
  const { colors: themeColors, isDark } = useAppTheme();
  useLocalization();
  const [openFilter, setOpenFilter] = useState<'status' | 'type' | null>(null);

  const typeOptions = ITEM_TYPES.map((type) => ({
    value: type,
    label: CARD_TYPE_LABELS[type],
    icon: CARD_TYPE_ICONS[type],
  }));
  const statusOptions = STATUS_OPTIONS.map(([value, label, icon]) => ({
    value,
    label,
    icon,
  }));

  return (
    <View className="w-full flex-row items-center gap-2 px-3 pt-3">
      <FilterDropdown
        label="Status"
        value={selectedStatus}
        options={statusOptions}
        onSelect={onSelectStatus}
        emptyIcon={ListFilter}
        emptyLabel="Status"
        selectedColor={
          selectedStatus === null
            ? themeColors.foreground
            : selectedStatus === 'want'
              ? themeColors.statusWant
              : selectedStatus === 'in-progress'
                ? themeColors.statusInProgress
                : themeColors.statusCompleted
        }
        open={openFilter === 'status'}
        onToggle={() => setOpenFilter((current) => (current === 'status' ? null : 'status'))}
        onClose={() => setOpenFilter(null)}
      />
      <FilterDropdown
        label="Type"
        value={selectedType}
        options={typeOptions}
        onSelect={onSelect}
        align="center"
        emptyIcon={Tags}
        emptyLabel="Type"
        selectedColor={themeColors.foreground}
        open={openFilter === 'type'}
        onToggle={() => setOpenFilter((current) => (current === 'type' ? null : 'type'))}
        onClose={() => setOpenFilter(null)}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={translate('Show archived cards')}
        accessibilityState={{ selected: showArchived }}
        onPress={onToggleArchived}
        className="h-9 flex-1 flex-row items-center justify-center gap-1.5 overflow-hidden rounded-2xl border border-theme-raised px-2 active:opacity-80"
        style={{
          ...(showArchived
            ? {
                backgroundColor: colorWithAlpha(themeColors.foreground, '1F'),
                borderColor: colorWithAlpha(themeColors.foreground, '66'),
              }
            : {}),
          shadowColor: themeColors.foreground,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0,
          shadowRadius: 8,
          elevation: 6,
        }}
      >
        {!showArchived && (
          <>
            <BlurView
              intensity={48}
              tint={isDark ? 'dark' : 'light'}
              pointerEvents="none"
              style={{ position: 'absolute', inset: 0 }}
            />
            <View
              pointerEvents="none"
              className="absolute inset-0 rounded-2xl bg-theme-canvas/20"
            />
          </>
        )}
        <Archive
          size={16}
          color={showArchived ? themeColors.foreground : themeColors.foreground}
          strokeWidth={2}
        />
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          className={`min-w-0 font-sans-${showArchived ? 'semibold' : 'medium'} text-sm text-theme-heading`}
          style={{ flexShrink: 1, maxWidth: '76%', textAlign: 'center' }}
        >
          {translate('Archived')}
        </Text>
      </Pressable>
    </View>
  );
}
