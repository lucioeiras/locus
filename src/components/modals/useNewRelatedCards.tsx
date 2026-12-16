import { RelatedCardsPicker } from '@/components/card/RelatedCardsPicker';
import { useLibraryData } from '@/hooks/useLibrary';
import { useAppTheme } from '@/lib/theme';
import { translate, useLocalization } from '@/lib/i18n';
import { Share2 } from '@keyline-icons/react-native/icons/share-2';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { RelatedCardTile } from '@/components/card/RelatedCardTile';
import { LocalizedText } from '@/components/LocalizedText';
import { isLinkableItem } from '@/lib/library/links';
import type { LibraryItem } from '@/lib/library/types';

export function useNewRelatedCards(visible: boolean, enabled = true) {
  useLocalization();
  const { state, searchItems, setRelatedItems } = useLibraryData();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!visible) {
      // Reset the per-modal draft when the add form closes.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedIds([]);
      setOpen(false);
    }
  }, [visible]);
  const { colors } = useAppTheme();
  const items = state.status === 'ready' ? state.result.items : [];
  const itemsById = new Map(items.map((item) => [item.id, item]));
  const sources = new Map(items.filter(isLinkableItem).map((item) => [item.id, item]));
  const selectedItems = selectedIds.flatMap((id) => {
    const item = itemsById.get(id);
    return item ? [item] : [];
  });
  const section =
    enabled && selectedItems.length > 0 ? (
      <View className="py-6 gap-6" testID="new-related-cards-section">
        <View className="flex-row items-center gap-2 px-6">
          <Share2 size={16} color={colors.gray11} />
          <Text className="font-sans-semibold text-sm tracking-wider uppercase text-gray11">
            <LocalizedText>Related cards (</LocalizedText>
            {selectedItems.length}
            <LocalizedText>)</LocalizedText>
          </Text>
        </View>
        <View className="flex-row px-2">
          {[0, 1].map((column) => (
            <View key={column} className="flex-1">
              {selectedItems
                .filter((_, index) => index % 2 === column)
                .map((item) => (
                  <RelatedCardTile
                    key={item.id}
                    item={item}
                    linkedItem={
                      (item.type === 'note' || item.type === 'quote') && item.linkedItemId
                        ? sources.get(item.linkedItemId)
                        : undefined
                    }
                    onPress={() => setOpen(true)}
                  />
                ))}
            </View>
          ))}
        </View>
      </View>
    ) : null;
  const action = enabled ? (
    <Button
      accessibilityLabel={translate('Select related cards')}
      onPress={() => setOpen(true)}
      icon={<Share2 size={24} color={colors.gray13} />}
    />
  ) : null;
  const picker = (
    <>
      {open && (
        <RelatedCardsPicker
          itemId="__new_card__"
          items={items}
          selectedIds={selectedIds}
          searchItems={(query, options) => searchItems({ searchQuery: query }, options)}
          onSave={async (ids) => setSelectedIds(ids)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
  const save = async (item: LibraryItem) => {
    if (selectedIds.length) await setRelatedItems(item.id, selectedIds);
  };
  return {
    relatedSection: section,
    relatedAction: action,
    relatedPicker: picker,
    saveRelatedItems: save,
  };
}
