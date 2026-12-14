import { useMemo } from 'react';
import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Check } from '@keyline-icons/react-native/icons/check';
import { Folder } from '@keyline-icons/react-native/icons/folder';
import { X } from '@keyline-icons/react-native/icons/x';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionFooter } from '@/components/ActionFooter';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { ModalSaveButton } from '@/components/ModalSaveButton';
import { ModalHeaderTitle } from '@/components/ModalHeaderTitle';
import { Button } from '@/components/Button';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

type NewFolderModalProps = {
  visible: boolean;
  onClose: () => void;
  onCreate: (name: string) => Promise<boolean>;
};

export function NewFolderModal({ visible, onClose, onCreate }: NewFolderModalProps) {
  const { colors: themeColors } = useAppTheme();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  useLocalization();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const canSave = name.trim().length > 0 && !saving;

  const handleClose = () => {
    if (saving) return;
    setName('');
    onClose();
  };

  const handleCreate = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const created = await onCreate(name.trim());
      if (created) {
        setName('');
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        testID="new-folder-modal-surface"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <View style={{ paddingTop: Math.max(insets.top, 16) }} className="flex-1 w-full relative">
          <ModalCloseButton onPress={handleClose} disabled={saving} />
          <ModalSaveButton>
            <Button
              size="small"
              accessibilityLabel={translate('Create folder')}
              variant="primary"
              onPress={handleCreate}
              disabled={!canSave}
              icon={
                saving ? (
                  <ActivityIndicator size={20} color={themeColors.gray1} />
                ) : (
                  <Check
                    size={20}
                    color={canSave ? themeColors.gray1 : themeColors.gray7}
                    strokeWidth={2}
                  />
                )
              }
            />
          </ModalSaveButton>
          <ModalHeaderTitle>
            <LocalizedText>Create a new folder</LocalizedText>
          </ModalHeaderTitle>
          <ScrollView
            className="flex-1 w-full"
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View className="px-10 pb-6">
              <Text className="text-center font-sans text-sm leading-relaxed text-gray9">
                <LocalizedText>
                  Add the folder name as a tag to any card to place it here.
                </LocalizedText>
              </Text>
            </View>

            <View className="mx-6 mb-3 flex-row items-center gap-3 rounded-2xl bg-gray3 px-4 py-3.5">
              <Folder size={20} color={themeColors.gray10} />
              <TextInput
                autoFocus
                value={name}
                onChangeText={setName}
                onSubmitEditing={handleCreate}
                returnKeyType="done"
                maxLength={40}
                placeholder={translate('Folder name')}
                placeholderTextColor={themeColors.gray7}
                accessibilityLabel={translate('Folder name')}
                className="flex-1 font-sans text-lg text-gray13 leading-tight"
                style={styles.borderlessInput}
                underlineColorAndroid="transparent"
              />
              {name.length > 0 && (
                <Pressable
                  onPress={() => setName('')}
                  hitSlop={10}
                  className="p-1.5 rounded-full bg-gray4 items-center justify-center active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel={translate('Clear folder name')}
                >
                  <X size={12} color={themeColors.gray11} strokeWidth={2} />
                </Pressable>
              )}
            </View>
          </ScrollView>

          <ActionFooter buttonSize="small" bottomInset={insets.bottom} overlay />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (themeColors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      width: '100%',
      backgroundColor: themeColors.gray2,
    },
    scrollContent: {
      flexGrow: 1,
      paddingTop: 64,
      paddingBottom: 160,
    },
    borderlessInput: {
      borderWidth: 0,
      backgroundColor: 'transparent',
    },
  });
