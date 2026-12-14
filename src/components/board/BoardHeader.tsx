import { Image } from 'expo-image';
import { ArrowLeftRight } from '@keyline-icons/react-native/icons/arrow-left-right';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { translate } from '@/lib/i18n';
import { useAppTheme } from '@/lib/theme';

const locusLogo = require('../../../assets/images/splash-icon.png');

export function BoardHeader({
  top,
  currentSpace,
  onSwitchSpace,
}: {
  top: number;
  currentSpace: string;
  onSwitchSpace: () => void;
}) {
  const { colors } = useAppTheme();

  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-4 h-12 flex-row items-center justify-center"
      style={{ top }}
    >
      <View className="absolute left-0">
        <Button
          testID="board-switch-space-button"
          accessibilityLabel={translate('Switch space. Current space: %{name}', {
            name: currentSpace,
          })}
          size="small"
          icon={<ArrowLeftRight size={20} />}
          onPress={onSwitchSpace}
        />
      </View>
      <View pointerEvents="none">
        <Image
          accessible
          accessibilityLabel="Locus"
          source={locusLogo}
          contentFit="contain"
          tintColor={colors.gray13}
          style={{ width: 52, height: 52 }}
        />
      </View>
    </View>
  );
}
