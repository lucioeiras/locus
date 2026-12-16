import { Folder } from '@keyline-icons/react-native/icons/folder';
import { Text, View } from 'react-native';

import { translate, useLocalization } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';

/**
 * Shown on the folders tab when the user has no folders yet. The illustration
 * is an empty version of the stacked-cards shape used by `FolderTile`, so the
 * empty state previews what a folder will look like once it exists. The
 * "New Folder" action stays in the floating button above the tab bar.
 */
export function FoldersEmptyState() {
  useLocalization();
  const { colors: themeColors } = useAppTheme();

  return (
    <View testID="folders-empty-state" className="flex-1 items-center justify-center px-8 pb-24">
      <View
        className="mb-8 h-[136px] w-[136px]"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View className="absolute left-4 top-2 h-[116px] w-[104px] -translate-x-[9px] translate-y-[5px] -rotate-[11deg] rounded-[10px] bg-gray3/50" />
        <View className="absolute left-4 top-2 h-[116px] w-[104px] translate-x-[9px] translate-y-[3px] rotate-[9deg] rounded-[10px] bg-gray3/70" />
        <View className="absolute left-4 top-2 h-[116px] w-[104px] items-center justify-center rounded-[10px] bg-gray3">
          <Folder size={32} color={themeColors.gray9} strokeWidth={1.75} />
        </View>
      </View>

      <Text className="text-center font-sans-semibold text-lg text-gray13">
        {translate('No folders yet')}
      </Text>
      <Text className="mt-2 text-center font-sans text-base text-gray9">
        {translate('Group cards by tag. Each folder shows every card tagged with its name.')}
      </Text>
    </View>
  );
}
