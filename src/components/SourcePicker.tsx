import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme } from '@/lib/theme';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { Search, X } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ItemCard } from '@/components/cards/ItemCard';
import {
  getLinkableTitle,
  getLinkableTypeLabel,
  isLinkableItem,
  type LinkableItem,
} from '@/lib/library/links';
import type { LibraryItem } from '@/lib/library/types';
import { ScreenHeader, SCREEN_HEADER_HEIGHT } from '@/components/ScreenHeader';
import { translate, useLocalization } from '@/lib/i18n';

const SEARCH_FIELD_HEIGHT = 52;

type Props = {
  visible: boolean;
  items: LibraryItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
};

export function SourcePicker({ visible, items, selectedId, onSelect, onClose }: Props) {
  const { colors: themeColors } = useAppTheme();
  useLocalization();
  const [query, setQuery] = useState('');
  const inputRef = useRef<TextInput>(null);
  const insets = useSafeAreaInsets();
  const matches = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return items
      .filter(isLinkableItem)
      .filter((item) =>
        `${getLinkableTitle(item)} ${getLinkableTypeLabel(item)}`
          .toLocaleLowerCase()
          .includes(search)
      );
  }, [items, query]);

  const choose = useCallback(
    (id: string) => {
      onSelect(id);
      setQuery('');
      onClose();
    },
    [onSelect, onClose]
  );

  const handleClear = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<LinkableItem>) => (
      <View style={styles.cardWrapper}>
        <ItemCard item={item} isSelected={selectedId === item.id} onPress={() => choose(item.id)} />
      </View>
    ),
    [selectedId, choose]
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-gray2">
        <ScreenHeader
          top={insets.top}
          blurExtraHeight={SEARCH_FIELD_HEIGHT + 12}
          title={translate('Select source')}
          left={
            <Button
              size="small"
              accessibilityLabel={translate('Close')}
              icon={<X size={20} color={themeColors.gray13} />}
              onPress={onClose}
            />
          }
        />

        {/* Grid */}
        <FlashList<LinkableItem>
          data={matches}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          numColumns={2}
          masonry
          optimizeItemArrangement
          extraData={selectedId}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            ...styles.contentContainer,
            paddingTop: insets.top + SCREEN_HEADER_HEIGHT + 12 + SEARCH_FIELD_HEIGHT + 16,
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          }}
          ListEmptyComponent={
            <Text className="font-sans text-sm text-gray7 text-center">
              {translate(query.trim() ? 'No matching content' : 'No content available to link')}
            </Text>
          }
        />
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: insets.top + SCREEN_HEADER_HEIGHT + 12,
            left: 0,
            right: 0,
            zIndex: 40,
          }}
        >
          {/* Search Bar */}
          <View
            className="mx-6 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4"
            style={{ height: SEARCH_FIELD_HEIGHT }}
          >
            <Search size={20} color={themeColors.gray11} />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={setQuery}
              placeholder={translate('Search your library')}
              placeholderTextColor={themeColors.gray7}
              className="flex-1 font-sans text-lg text-gray13 leading-tight"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="never"
            />
            {query.length > 0 && (
              <Pressable
                onPress={handleClear}
                hitSlop={10}
                className="p-1.5 rounded-full bg-gray4 items-center justify-center active:opacity-70"
                accessibilityLabel={translate('Clear search')}
              >
                <X size={12} color={themeColors.gray11} strokeWidth={2} />
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  contentContainer: {
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 40,
  },
  cardWrapper: {
    width: '100%',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingBottom: 16,
  },
});
