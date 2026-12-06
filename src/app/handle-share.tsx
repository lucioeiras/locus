import { router } from 'expo-router';
import { useIncomingShare, type SharePayload } from 'expo-sharing';
import { useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { NewImageModal } from '@/components/modals/NewImageModal';
import { NewLinkModal } from '@/components/modals/NewLinkModal';
import { NewNoteModal } from '@/components/modals/NewNoteModal';
import { NewPdfModal } from '@/components/modals/NewPdfModal';
import { useLibraryData } from '@/hooks/useLibrary';
import { getSourceId } from '@/lib/library/storage';
import { translate, useLocalization } from '@/lib/i18n';
import { cardFromPayload } from '@/lib/sharing/incoming';

function ShareBatch({ payloads, clear }: { payloads: SharePayload[]; clear: () => void }) {
  useLocalization();
  const { source } = useLibraryData();
  const [destination] = useState(() => getSourceId(source));
  const wrongSource = destination !== getSourceId(source);
  const cards = useMemo(() => {
    const unique = new Map<string, NonNullable<ReturnType<typeof cardFromPayload>>>();
    for (const payload of payloads) {
      const card = cardFromPayload(payload);
      if (!card) continue;
      const key =
        card.kind === 'link'
          ? `link:${card.url}`
          : card.kind === 'note'
            ? `note:${card.text}`
            : `${card.kind}:${card.asset.uri}`;
      if (!unique.has(key)) unique.set(key, card);
    }
    return [...unique.values()];
  }, [payloads]);
  const [index, setIndex] = useState(0);
  const saved = useRef<number | null>(null);
  const card = cards[index];
  const finish = () => {
    clear();
    router.replace('/(tabs)/board');
  };
  const advance = () => {
    saved.current = null;
    setIndex((current) => current + 1);
  };
  const onClose = () => {
    if (saved.current !== index) {
      finish();
      return;
    }
    if (index + 1 >= cards.length) finish();
    else advance();
  };
  const onSaved = () => {
    saved.current = index;
  };
  const visible = Boolean(card) && !wrongSource;
  return (
    <View className="flex-1 bg-gray2 items-center justify-center px-8">
      {wrongSource && (
        <Text accessibilityRole="alert" className="font-sans text-base text-gray9 text-center">
          {translate(
            'The library changed. Return to the original space to continue importing these items.'
          )}
        </Text>
      )}
      {!card && (
        <Button
          accessibilityLabel={translate('Back to board')}
          text={translate('Back to board')}
          onPress={finish}
        />
      )}
      {card?.kind === 'link' && (
        <NewLinkModal
          key={index}
          visible={visible}
          initialUrl={card.url}
          initialTitle={card.title}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
      {card?.kind === 'note' && (
        <NewNoteModal
          key={index}
          visible={visible}
          initialText={card.text}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
      {card?.kind === 'image' && (
        <NewImageModal
          key={index}
          visible={visible}
          imageAsset={card.asset}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
      {card?.kind === 'pdf' && (
        <NewPdfModal
          key={index}
          visible={visible}
          pdfAsset={card.asset}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </View>
  );
}

export default function HandleShareScreen() {
  const { sharedPayloads, clearSharedPayloads } = useIncomingShare();
  return <ShareBatch payloads={sharedPayloads} clear={clearSharedPayloads} />;
}
