import { useMemo } from 'react';
import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme, type ThemeColors } from '@/lib/theme';
import { Check, Folder, X } from 'lucide-react-native';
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
                  <ActivityIndicator size={20} color={themeColors.inverse} />
                ) : (
                  <Check
                    size={20}
                    color={canSave ? themeColors.inverse : themeColors.muted}
                    strokeWidth={2}
                  />
                )
              }
            />
          </ModalSaveButton>
          <ScrollView
            className="flex-1 w-full"
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View className="gap-3 px-8 py-8 pt-0">
              <Text className="font-sans-semibold text-2xl text-theme-foreground">
                <LocalizedText>Create a new folder</LocalizedText>
              </Text>
              <Text className="font-sans text-base text-theme-secondary leading-relaxed">
                <LocalizedText>
                  Add the folder name as a tag to any card to place it here.
                </LocalizedText>
              </Text>
            </View>

            <View className="flex-row items-center gap-4 py-5 px-8 border-t border-b border-theme-raised">
              <Folder size={20} color={themeColors.body} />
              <TextInput
                autoFocus
                value={name}
                onChangeText={setName}
                onSubmitEditing={handleCreate}
                returnKeyType="done"
                maxLength={40}
                placeholder={translate('Folder name')}
                placeholderTextColor={themeColors.muted}
                accessibilityLabel={translate('Folder name')}
                className="flex-1 font-sans text-xl text-theme-foreground leading-tight"
                style={styles.borderlessInput}
                underlineColorAndroid="transparent"
              />
              {name.length > 0 && (
                <Pressable
                  onPress={() => setName('')}
                  hitSlop={10}
                  className="p-1.5 rounded-2xl bg-theme-raised items-center justify-center active:opacity-70"
                  accessibilityRole="button"
                  accessibilityLabel={translate('Clear folder name')}
                >
                  <X size={12} color={themeColors.heading} strokeWidth={2} />
                </Pressable>
              )}
            </View>
          </ScrollView>

          <ActionFooter buttonSize="small" bottomInset={insets.bottom} />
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
      backgroundColor: themeColors.canvas,
    },
    scrollContent: {
      flexGrow: 1,
      paddingTop: 56,
      paddingBottom: 40,
    },
    borderlessInput: {
      borderWidth: 0,
      backgroundColor: 'transparent',
    },
  });
