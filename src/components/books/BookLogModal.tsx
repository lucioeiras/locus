import { ThemedModal as Modal } from '@/components/ThemedModal';
import { useAppTheme } from '@/lib/theme';
import { Calendar, Check, SquarePen, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionFooter } from '@/components/ActionFooter';
import { Button } from '@/components/Button';
import { BookLogCalendarGrid } from '@/components/books/BookLogCalendarGrid';
import { localDateKey, monthFromKey } from '@/components/books/bookLogDates';
import type { BookItem, BookReadingLog } from '@/lib/library/types';
import { LocalizedText } from '@/components/LocalizedText';
import { translate, useLocalization } from '@/lib/i18n';

type BookLogModalProps = {
  visible: boolean;
  book: BookItem;
  initialDate?: string;
  latestPage?: number;
  existingLog?: BookReadingLog;
  initialNote?: string;
  onSave: (
    date: string,
    page: number,
    note: string,
    totalPages?: number,
    existingLog?: BookReadingLog
  ) => Promise<void>;
  onDelete: (existingLog: BookReadingLog) => Promise<void>;
  onSaved: (date: string) => void;
  onClose: () => void;
};

export function BookLogModal({
  visible,
  book,
  initialDate,
  latestPage,
  existingLog,
  initialNote,
  onSave,
  onDelete,
  onSaved,
  onClose,
}: BookLogModalProps) {
  const { colors: themeColors } = useAppTheme();
  useLocalization();
  const insets = useSafeAreaInsets();
  const [formMonth, setFormMonth] = useState(() =>
    monthFromKey(existingLog?.date ?? initialDate ?? localDateKey(new Date()))
  );
  const [date, setDate] = useState(
    () => existingLog?.date ?? initialDate ?? localDateKey(new Date())
  );
  const [page, setPage] = useState(() =>
    existingLog ? String(existingLog.page) : latestPage === undefined ? '' : String(latestPage)
  );
  const [totalPages, setTotalPages] = useState(() =>
    book.pageCount ? String(book.pageCount) : ''
  );
  const [note, setNote] = useState(initialNote ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    if (!saving) onClose();
  };

  const save = async () => {
    if (date > localDateKey(new Date())) {
      setError(translate('Choose a date that is not in the future.'));
      return;
    }
    const currentPage = Number(page);
    const enteredTotal = totalPages.trim() ? Number(totalPages) : undefined;
    const effectiveTotal =
      enteredTotal ?? (book.pageCount && book.pageCount > 0 ? book.pageCount : null);
    if (
      enteredTotal !== undefined &&
      (!/^\d+$/.test(totalPages.trim()) || !Number.isSafeInteger(enteredTotal) || enteredTotal < 1)
    ) {
      setError('Enter a valid total page count.');
      return;
    }
    if (
      !/^\d+$/.test(page.trim()) ||
      !Number.isSafeInteger(currentPage) ||
      (effectiveTotal !== null && effectiveTotal !== undefined && currentPage > effectiveTotal)
    ) {
      setError(
        effectiveTotal
          ? `Enter a page between 0 and ${effectiveTotal}.`
          : 'Enter a valid page number.'
      );
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(date, currentPage, note.trim(), enteredTotal, existingLog);
      onSaved(date);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save reading log.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    if (!existingLog || saving) return;
    Alert.alert(
      translate('Remove reading log?'),
      translate('This reading entry will be removed.'),
      [
        { text: translate('Cancel'), style: 'cancel' },
        {
          text: translate('Remove'),
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            setError('');
            try {
              await onDelete(existingLog);
              onClose();
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : 'Could not remove reading log.');
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-theme-canvas"
      >
        <View className="flex-1" style={{ paddingTop: Math.max(insets.top, 16) }}>
          <ScrollView
            className="flex-1"
            contentContainerStyle={{ paddingTop: 20, paddingBottom: 120 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View className="gap-3 px-8 pb-8">
              <Text className="font-sans-semibold text-2xl text-theme-foreground">
                <LocalizedText>Log reading</LocalizedText>
              </Text>
              <Text className="font-sans text-base text-theme-secondary leading-relaxed">
                <LocalizedText>
                  Track where you are in this book and save a thought from today.
                </LocalizedText>
              </Text>
            </View>

            <View className="border-t border-b border-theme-raised px-8 py-6 gap-5">
              <View className="flex-row items-center gap-2">
                <Calendar size={14} color={themeColors.heading} strokeWidth={2} />
                <Text className="font-sans-semibold text-sm tracking-wider uppercase text-theme-heading">
                  <LocalizedText>Reading date</LocalizedText>
                </Text>
              </View>

              <BookLogCalendarGrid
                month={formMonth}
                logs={[]}
                selectedDate={date}
                onChangeMonth={setFormMonth}
                onPressDate={setDate}
              />
            </View>

            <View className="flex-row gap-6 border-b border-theme-raised">
              <TextInput
                value={page}
                onChangeText={setPage}
                keyboardType="number-pad"
                placeholder={translate('Current page')}
                placeholderTextColor={themeColors.muted}
                accessibilityLabel={translate('Current page')}
                className="font-sans text-lg text-theme-foreground flex-1 px-8 py-6 leading-tight border-r border-theme-raised"
              />
              <TextInput
                value={totalPages}
                onChangeText={setTotalPages}
                keyboardType="number-pad"
                placeholder={translate('Total pages')}
                placeholderTextColor={themeColors.muted}
                accessibilityLabel={translate('Total pages')}
                className="font-sans text-lg text-theme-foreground flex-1 px-8 py-6 leading-tight"
              />
            </View>

            <View className="px-8 py-6 gap-4">
              <View className="flex-row items-center gap-2">
                <SquarePen size={14} color={themeColors.heading} strokeWidth={2} />
                <Text className="font-sans-semibold text-sm tracking-wider uppercase text-theme-heading">
                  <LocalizedText>Note</LocalizedText>
                </Text>
              </View>
              <TextInput
                value={note}
                onChangeText={setNote}
                multiline
                textAlignVertical="top"
                placeholder={translate('What stood out today?')}
                placeholderTextColor={themeColors.muted}
                accessibilityLabel={translate('Reading note')}
                className="min-h-24 font-sans text-base text-theme-bright leading-relaxed"
              />
            </View>

            {!!error && (
              <View className="mx-8 rounded-xl border border-rose-800/60 bg-theme-pink/10 p-4">
                <Text className="font-sans text-sm text-theme-pink leading-relaxed">{error}</Text>
              </View>
            )}
          </ScrollView>

          <ActionFooter bottomInset={insets.bottom} buttonSize="small" overlay>
            <Button
              accessibilityLabel={translate('Cancel')}
              onPress={close}
              disabled={saving}
              icon={<X size={20} color={themeColors.foreground} strokeWidth={2} />}
              text={translate('Cancel')}
            />
            {existingLog && (
              <Button
                accessibilityLabel={translate('Remove reading log')}
                onPress={confirmDelete}
                disabled={saving}
                icon={<Trash2 size={20} color={themeColors.red} />}
                contentColor={themeColors.red}
                text={translate('Remove')}
              />
            )}
            <Button
              accessibilityLabel={translate('Save reading log')}
              onPress={() => void save()}
              disabled={saving}
              variant="primary"
              backgroundColor={themeColors.amber}
              contentColor={themeColors.inverse}
              icon={
                saving ? (
                  <ActivityIndicator size={20} color={themeColors.inverse} />
                ) : (
                  <Check size={20} color={themeColors.inverse} strokeWidth={2} />
                )
              }
              text={translate('Save log')}
            />
          </ActionFooter>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
