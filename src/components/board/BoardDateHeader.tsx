import { Text, View } from 'react-native';

import { useLocalization } from '@/lib/i18n';
import {
  formatDateHeader,
  type BoardDateHeader as BoardDateHeaderRow,
} from '@/lib/library/dateGrouping';

export function BoardDateHeader({ header }: { header: BoardDateHeaderRow }) {
  const { language } = useLocalization();
  const label = formatDateHeader(header, { language, now: new Date() });

  return (
    <View className="px-2 pb-3 pt-2">
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        className="font-sans-medium text-base text-gray11"
      >
        {label}
      </Text>
    </View>
  );
}
