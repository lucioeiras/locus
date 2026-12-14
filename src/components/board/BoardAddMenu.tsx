import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type AudioRecorder,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { BookOpen } from '@keyline-icons/react-native/icons/book-open';
import { Clapperboard } from '@keyline-icons/react-native/icons/clapperboard';
import { EighthNote } from '@keyline-icons/react-native/icons/eighth-note';
import { FileText } from '@keyline-icons/react-native/icons/file-text';
import { Gamepad } from '@keyline-icons/react-native/icons/gamepad';
import { Images } from '@keyline-icons/react-native/icons/images';
import { LinkIcon } from '@keyline-icons/react-native/icons/link';
import { Mic } from '@keyline-icons/react-native/icons/mic';
import { SquarePen } from '@keyline-icons/react-native/icons/square-pen';
import { Tv } from '@keyline-icons/react-native/icons/tv';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { AddActionIconSlot } from '@/components/AddActionIconSlot';
import { DROPDOWN_ROW_CLASS, DropdownPanel } from '@/components/menus/DropdownPanel';
import type { BoardCaptureAction, CaptureInput } from '@/hooks/useBoardCapture';
import { translate, useLocalization } from '@/lib/i18n';
import { buildAudioWaveform, normalizeAudioMetering } from '@/lib/library/audioWaveform';
import { useAppTheme } from '@/lib/theme';

const OPTIONS = [
  { item: 'game', label: 'Game', icon: Gamepad },
  { item: 'tvshow', label: 'TV Show', icon: Tv },
  { item: 'movie', label: 'Movie', icon: Clapperboard },
  { item: 'music', label: 'Music', icon: EighthNote },
  { item: 'book', label: 'Book', icon: BookOpen },
  { item: 'audio', label: 'Record audio', icon: Mic },
  { item: 'pdf', label: 'PDF', icon: FileText },
  { item: 'video', label: 'Photos and videos', icon: Images },
  { item: 'link', label: 'Link', icon: LinkIcon },
  { item: 'note', label: 'Note, quote or to-do', icon: SquarePen },
] as const;

type Props = {
  top: number;
  bottom: number;
  blurTarget?: RefObject<View | null>;
  input: CaptureInput | null;
  onCapture: (action: BoardCaptureAction) => void;
  onClose: () => void;
};

const resetAudioMode = () => setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });

async function discardWebRecording(recorder: AudioRecorder) {
  if (!recorder.isRecording) return;
  await recorder.stop();
  if (recorder.uri) URL.revokeObjectURL(recorder.uri);
}

export function BoardAddMenu({ top, bottom, blurTarget, input, onCapture, onClose }: Props) {
  const { colors } = useAppTheme();
  useLocalization();
  const { height, width } = useWindowDimensions();
  const optionsScrollRef = useRef<ScrollView>(null);
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    directory: 'document',
    isMeteringEnabled: true,
  });
  const { isRecording, durationMillis, metering } = useAudioRecorderState(recorder, 100);
  const waveformSamples = useRef<number[]>([]);
  const active = useRef(false);
  const recordingMode = useRef(false);
  const handledInput = useRef<CaptureInput | null>(null);
  const pendingInput = useRef<CaptureInput['item'] | null>(null);
  const [busyInput, setBusyInput] = useState<CaptureInput['item'] | null>(null);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      // The web recorder releases its microphone stream when explicitly stopped.
      if (Platform.OS === 'web') void discardWebRecording(recorder).catch(() => {});
      if (recordingMode.current) void resetAudioMode().catch(() => {});
    };
  }, [recorder]);

  useEffect(() => {
    if (isRecording && metering !== undefined) {
      waveformSamples.current.push(normalizeAudioMetering(metering));
    }
  }, [isRecording, durationMillis, metering]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const closeOnEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') onClose();
      };
      document.addEventListener('keydown', closeOnEscape);
      return () => document.removeEventListener('keydown', closeOnEscape);
    }

    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  const captureInput = useCallback(
    async (item: CaptureInput['item']) => {
      if (pendingInput.current) return;
      pendingInput.current = item;
      setBusyInput(item);
      try {
        if (item === 'audio') {
          const status = recorder.getStatus();
          if (status.isRecording) {
            if (status.metering !== undefined) {
              waveformSamples.current.push(normalizeAudioMetering(status.metering));
            }
            await recorder.stop();
            try {
              await resetAudioMode();
              recordingMode.current = false;
            } catch {
              // Keep the captured audio available and retry restoring the mode on cleanup.
            }
            if (active.current && recorder.uri) {
              onCapture({
                item: 'audio',
                audioAsset: {
                  uri: recorder.uri,
                  durationMs: status.durationMillis,
                  waveform: buildAudioWaveform(waveformSamples.current),
                },
              });
            } else if (Platform.OS === 'web' && recorder.uri) {
              URL.revokeObjectURL(recorder.uri);
            }
            return;
          }

          const permission = await AudioModule.requestRecordingPermissionsAsync();
          if (!active.current) return;
          if (!permission.granted) {
            Alert.alert(
              translate('Microphone access required'),
              translate('Allow microphone access to record audio.')
            );
            return;
          }
          await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
          if (!active.current) {
            await resetAudioMode();
            return;
          }
          recordingMode.current = true;
          await recorder.prepareToRecordAsync();
          if (!active.current) {
            if (Platform.OS === 'web') {
              recorder.record();
              await discardWebRecording(recorder);
            }
            return;
          }
          waveformSamples.current = [];
          recorder.record();
        } else if (item === 'pdf') {
          const result = await File.pickFileAsync({ mimeTypes: ['application/pdf'] });
          if (active.current && !result.canceled && result.result) {
            onCapture({
              item: 'pdf',
              pdfAsset: { uri: result.result.uri, fileName: result.result.name },
            });
          }
        } else {
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: item === 'image' ? ['images'] : ['images', 'videos'],
            allowsMultipleSelection: true,
            selectionLimit: 10,
            allowsEditing: false,
            quality: 1,
          });
          if (!active.current || result.canceled || !result.assets.length) return;
          const videos = result.assets.filter((asset) => asset.type === 'video');
          if (videos.length === 1 && result.assets.length === 1) {
            const { uri, fileName, fileSize } = videos[0];
            onCapture({ item: 'video', videoAsset: { uri, fileName, fileSize } });
          } else if (videos.length === 0) {
            onCapture({
              item: 'image',
              imageAssets: result.assets
                .slice(0, 10)
                .map(({ uri, fileName, mimeType, assetId }) => ({
                  uri,
                  fileName,
                  mimeType,
                  assetId,
                })),
            });
          } else {
            Alert.alert(
              translate('Select images or one video'),
              translate('Choose up to 10 images, or select one video at a time.')
            );
          }
        }
      } catch (error) {
        if (item === 'audio' && recordingMode.current) {
          await resetAudioMode().catch(() => {});
          recordingMode.current = false;
        }
        if (active.current) {
          Alert.alert(
            translate(item === 'audio' ? 'Audio recording failed' : 'Error'),
            error instanceof Error ? error.message : translate('Try again.')
          );
        }
      } finally {
        pendingInput.current = null;
        if (active.current) setBusyInput(null);
      }
    },
    [onCapture, recorder]
  );

  useEffect(() => {
    if (!input || handledInput.current === input || pendingInput.current || isRecording) return;
    handledInput.current = input;
    if (Platform.OS !== 'web') void captureInput(input.item);
  }, [busyInput, captureInput, input, isRecording]);

  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.overlay]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={translate('Close add menu')}
        onPress={onClose}
        onAccessibilityEscape={onClose}
        style={StyleSheet.absoluteFill}
      />
      <DropdownPanel
        accessibilityLabel={translate('Add new item')}
        onAccessibilityEscape={onClose}
        blurTarget={blurTarget}
        style={{ bottom, maxHeight: Math.max(0, height - top - bottom), maxWidth: width - 32 }}
        className="absolute right-4"
      >
        <ScrollView
          ref={optionsScrollRef}
          contentContainerClassName="p-2.5"
          keyboardShouldPersistTaps="always"
          onContentSizeChange={() => optionsScrollRef.current?.scrollToEnd({ animated: false })}
        >
          {OPTIONS.map(({ item, label, icon: Icon }) => {
            const recording = item === 'audio' && isRecording;
            const busy = item === busyInput || (item === 'video' && busyInput === 'image');
            const disabled = busyInput !== null || (isRecording && !recording);
            const actionLabel = translate(recording ? 'Stop audio recording' : label);
            return (
              <Pressable
                key={item}
                accessibilityRole="menuitem"
                accessibilityLabel={actionLabel}
                accessibilityState={{ disabled, busy }}
                onAccessibilityEscape={onClose}
                disabled={disabled}
                className={`${DROPDOWN_ROW_CLASS} gap-2`}
                onPress={() => {
                  if (item === 'audio' || item === 'pdf' || item === 'video') {
                    void captureInput(item);
                  } else {
                    onCapture({ item });
                  }
                }}
              >
                <AddActionIconSlot>
                  {busy ? (
                    <ActivityIndicator size="small" color={colors.gray13} />
                  ) : (
                    <Icon size={17} color={recording ? colors.red1 : colors.gray13} />
                  )}
                </AddActionIconSlot>
                <Text className="min-w-0 shrink font-sans-medium text-base text-gray11">
                  {recording
                    ? translate('Recording · %{seconds}s', {
                        seconds: Math.floor(durationMillis / 1000),
                      })
                    : actionLabel}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </DropdownPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { zIndex: 1001, elevation: 1001 },
});
