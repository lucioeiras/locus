import { router } from 'expo-router';
import { useIncomingShare, type SharePayload } from 'expo-sharing';
import { useMemo, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';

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
  const cards = useMemo(
    () =>
      payloads.flatMap((payload) => {
        const card = cardFromPayload(payload);
        return card ? [card] : [];
      }),
    [payloads]
  );
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const saved = useRef<number | null>(null);
  const card = cards[index];
  const unsupported = payloads.length - cards.length;
  const progress = translate('Shared item %{current} of %{total}', {
    current: index + 1,
    total: cards.length,
  });
  const finish = () => {
    clear();
    router.dismissAll();
    router.replace('/(tabs)/board');
  };
  const advance = () => {
    saved.current = null;
    setEditing(false);
    setIndex((current) => current + 1);
  };
  const onClose = () => {
    if (saved.current === index) advance();
    else setEditing(false);
  };
  const onSaved = () => {
    saved.current = index;
  };
  const discard = () =>
    Alert.alert(
      translate('Discard remaining shared items?'),
      translate('Unsaved items will be removed from this share. Saved cards will be kept.'),
      [
        { text: translate('Cancel'), style: 'cancel' },
        { text: translate('Discard'), style: 'destructive', onPress: finish },
      ]
    );
  const visible = editing && !wrongSource;
  return (
    <View className="flex-1 bg-theme-canvas items-center justify-center px-8 gap-4">
      <Text
        accessibilityLiveRegion="polite"
        className="font-sans-semibold text-xl text-theme-foreground text-center"
      >
        {card
          ? progress
          : translate(cards.length ? 'Shared items processed' : 'Nothing to add from this share')}
      </Text>
      {unsupported > 0 && (
        <Text className="font-sans text-base text-theme-secondary text-center">
          {translate('%{count} shared item(s) are unsupported and cannot be imported.', {
            count: unsupported,
          })}
        </Text>
      )}
      {wrongSource && (
        <Text
          accessibilityRole="alert"
          className="font-sans text-base text-theme-secondary text-center"
        >
          {translate(
            'The library changed. Return to the original space to continue importing these items.'
          )}
        </Text>
      )}
      {card && (
        <>
          <Button
            accessibilityLabel={translate('Open shared item')}
            text={translate('Open shared item')}
            disabled={wrongSource}
            onPress={() => setEditing(true)}
          />
          <Button
            accessibilityLabel={translate('Skip shared item')}
            text={translate('Skip shared item')}
            onPress={advance}
          />
          <Button
            accessibilityLabel={translate('Discard remaining shared items')}
            text={translate('Discard remaining shared items')}
            onPress={discard}
          />
        </>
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
          shareProgress={progress}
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
          shareProgress={progress}
          initialText={card.text}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
      {card?.kind === 'image' && (
        <NewImageModal
          key={index}
          visible={visible}
          shareProgress={progress}
          imageAsset={card.asset}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
      {card?.kind === 'pdf' && (
        <NewPdfModal
          key={index}
          visible={visible}
          shareProgress={progress}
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
  const signature = JSON.stringify(sharedPayloads);
  const [inbox, setInbox] = useState({ signature, payloads: sharedPayloads });
  if (inbox.signature !== signature) {
    setInbox({ signature, payloads: [...inbox.payloads, ...sharedPayloads] });
  }
  return <ShareBatch payloads={inbox.payloads} clear={clearSharedPayloads} />;
}
