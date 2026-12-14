import { useAppTheme } from '@/lib/theme';
import { Bin2 } from '@keyline-icons/react-native/icons/bin-2';
import { BookOpenText } from '@keyline-icons/react-native/icons/book-open-text';
import { Bookmark } from '@keyline-icons/react-native/icons/bookmark';
import { Copy } from '@keyline-icons/react-native/icons/copy';
import { Download } from '@keyline-icons/react-native/icons/download';
import { FileText } from '@keyline-icons/react-native/icons/file-text';
import { FolderPlus } from '@keyline-icons/react-native/icons/folder-plus';
import { Mic } from '@keyline-icons/react-native/icons/mic';
import { Share2 } from '@keyline-icons/react-native/icons/share-2';
import { SquareArrowOutUpRight } from '@keyline-icons/react-native/icons/square-arrow-out-up-right';
import { SquarePen } from '@keyline-icons/react-native/icons/square-pen';
import { Upload } from '@keyline-icons/react-native/icons/upload';

import { BlurView } from 'expo-blur';
import { Pressable, View } from 'react-native';

import { translate, useLocalization } from '@/lib/i18n';
import { colorWithAlpha } from '@/lib/theme/palette';

import type { LibraryItem } from '@/lib/library/types';

/** Height of the actions pill; the detail screen centers it on the section boundary. */
export const CARD_ACTIONS_PILL_HEIGHT = 56;

type CardActionsProps = {
  item: LibraryItem;
  onDelete: () => void;
  onAddToFolder: () => void;
  onManageRelatedCards: () => void;
  onAddSource: () => void;
  onDownload: () => void;
  onCopy: () => void;
  onShare: () => void;
  onOpenLink: () => void;
  onOpenReadingMode?: () => void;
  onOpenPdf: () => void;
  onEditNote: () => void;
  onTranscribeAudio?: () => void;
  isTranscribingAudio?: boolean;
  showTranscribeAudio?: boolean;
};

export function CardActions({
  item,
  onDelete,
  onAddToFolder,
  onManageRelatedCards,
  onAddSource,
  onDownload,
  onCopy,
  onShare,
  onOpenLink,
  onOpenReadingMode,
  onOpenPdf,
  onEditNote,
  onTranscribeAudio,
  isTranscribingAudio = false,
  showTranscribeAudio,
}: CardActionsProps) {
  const { colors: themeColors, isDark } = useAppTheme();
  useLocalization();
  const isLink = ['link', 'article', 'youtube', 'tiktok', 'tweet', 'reddit'].includes(item.type);
  const isArticle = item.type === 'article';
  const isImage = item.type === 'image';
  const isPdf = item.type === 'pdf';
  const isMusic = item.type === 'music';
  const isGame = item.type === 'game';
  const isNoteOrQuote = item.type === 'note' || item.type === 'quote';
  const actions = [
    {
      accessibilityLabel: 'Delete',
      icon: <Bin2 size={22} color={themeColors.gray13} />,
      onPress: onDelete,
    },
    {
      accessibilityLabel: 'Add to folder',
      icon: <FolderPlus size={22} color={themeColors.gray13} />,
      onPress: onAddToFolder,
    },
    {
      accessibilityLabel: 'Manage related cards',
      icon: <Share2 size={22} color={themeColors.gray13} />,
      onPress: onManageRelatedCards,
    },
    ...(isNoteOrQuote
      ? [
          {
            accessibilityLabel: 'Add source',
            icon: <Bookmark size={22} color={themeColors.gray13} />,
            onPress: onAddSource,
          },
        ]
      : []),
    ...(isImage
      ? [
          {
            accessibilityLabel: 'Download image',
            icon: <Download size={22} color={themeColors.gray13} />,
            onPress: onDownload,
          },
        ]
      : []),
    ...((showTranscribeAudio ?? (item.type === 'audio' && !item.transcript?.trim())) &&
    item.type === 'audio' &&
    onTranscribeAudio &&
    !isTranscribingAudio
      ? [
          {
            accessibilityLabel: 'Transcribe audio',
            icon: <Mic size={22} color={themeColors.gray13} />,
            onPress: onTranscribeAudio,
          },
        ]
      : []),
    ...(isImage ||
    isNoteOrQuote ||
    isPdf ||
    isMusic ||
    item.type === 'movie' ||
    item.type === 'tvshow'
      ? [
          {
            accessibilityLabel: 'Copy',
            icon: <Copy size={22} color={themeColors.gray13} />,
            onPress: onCopy,
          },
        ]
      : []),
    ...(item.type === 'note'
      ? [
          {
            accessibilityLabel: 'Edit note',
            icon: <SquarePen size={22} color={themeColors.gray13} />,
            onPress: onEditNote,
          },
        ]
      : []),
    ...(isLink ||
    isImage ||
    isPdf ||
    isMusic ||
    isGame ||
    item.type === 'movie' ||
    item.type === 'tvshow' ||
    item.type === 'book'
      ? [
          {
            accessibilityLabel: 'Share',
            icon: <Upload size={22} color={themeColors.gray13} />,
            onPress: onShare,
          },
        ]
      : []),
    ...(isArticle && onOpenReadingMode
      ? [
          {
            accessibilityLabel: translate('Reading mode'),
            icon: <BookOpenText size={22} color={themeColors.gray13} />,
            onPress: onOpenReadingMode,
          },
        ]
      : []),
    ...(isLink ||
    (item.type === 'book' && Boolean(item.url)) ||
    (isMusic && Boolean(item.externalUrl)) ||
    (isGame && Boolean(item.website)) ||
    (item.type === 'movie' && Boolean(item.tmdbId)) ||
    (item.type === 'tvshow' && Boolean(item.tmdbId))
      ? [
          {
            accessibilityLabel: 'Open link',
            icon: <SquareArrowOutUpRight size={22} color={themeColors.gray13} />,
            onPress: onOpenLink,
          },
        ]
      : []),
    ...(isPdf
      ? [
          {
            accessibilityLabel: 'Open PDF',
            icon: <FileText size={22} color={themeColors.gray13} strokeWidth={2} />,
            onPress: onOpenPdf,
          },
        ]
      : []),
  ];

  return (
    <View
      testID="card-actions-pill"
      className="flex-row items-center gap-2 self-center overflow-hidden rounded-full border border-gray4"
      style={{ height: CARD_ACTIONS_PILL_HEIGHT, paddingHorizontal: 16 }}
    >
      <BlurView
        intensity={48}
        tint={isDark ? 'dark' : 'light'}
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
      />
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          backgroundColor: colorWithAlpha(themeColors.gray2, '99'),
        }}
      />
      {actions.map((action) => (
        <Pressable
          key={action.accessibilityLabel}
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          hitSlop={4}
          className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
        >
          {action.icon}
        </Pressable>
      ))}
    </View>
  );
}
