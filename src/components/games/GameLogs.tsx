import { useAppTheme } from '@/lib/theme';
import { Gamepad2 } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { LocalizedText } from '@/components/LocalizedText';
import { LogCalendarGrid } from '@/components/activity/LogCalendarGrid';
import { localDateKey, monthFromKey } from '@/components/books/bookLogDates';
import { GameLogModal } from './GameLogModal';
import type { GameItem, GamePlayLog } from '@/lib/library/types';

export function GameLogs({
  game,
  onSave,
  onDelete,
  getNoteText,
  openOnMount = false,
}: {
  game: GameItem;
  onSave: (date: string, note: string, existingLog?: GamePlayLog) => Promise<void>;
  onDelete: (log: GamePlayLog) => Promise<void>;
  getNoteText: (id: string) => string | undefined;
  openOnMount?: boolean;
}) {
  const { colors: themeColors } = useAppTheme();
  const logs = game.playLogs ?? [];
  const canCreate = game.progressStatus === 'in-progress';
  const [month, setMonth] = useState(() => monthFromKey(localDateKey(new Date())));
  const [selectedDate, setSelectedDate] = useState<string>();
  const [form, setForm] = useState<{
    key: number;
    log?: GamePlayLog;
    date: string;
  } | null>(() => (openOnMount && canCreate ? { key: 0, date: localDateKey(new Date()) } : null));
  const openForm = (date: string, log?: GamePlayLog) => {
    setForm({ key: Date.now(), date, log });
  };
  return (
    <View className="border-b border-theme-raised pt-6 gap-5">
      <View className="flex-row items-center gap-2 px-6">
        <Gamepad2 size={14} color={themeColors.foreground} strokeWidth={2} />
        <Text className="font-sans-semibold text-sm tracking-wider uppercase text-theme-heading">
          <LocalizedText>Play logs</LocalizedText>
        </Text>
      </View>
      <View className="mb-8 px-6">
        <LogCalendarGrid
          month={month}
          logs={logs}
          loggedLabel="play logged"
          selectedDate={selectedDate}
          onChangeMonth={setMonth}
          onPressDate={(date) => {
            if (date > localDateKey(new Date())) return;
            setSelectedDate(date);
            const existingLog = logs
              .filter((log) => log.date === date)
              .sort(
                (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)
              )[0];
            if (existingLog) openForm(date, existingLog);
            else if (canCreate) openForm(date);
          }}
        />
        {logs.length === 0 && (
          <Text className="mt-4 font-sans text-sm text-theme-muted">
            <LocalizedText>No play logs yet.</LocalizedText>
          </Text>
        )}
      </View>
      {form && (
        <GameLogModal
          key={form.key}
          visible
          initialDate={form.date}
          existingLog={form.log}
          initialNote={form.log?.noteId ? getNoteText(form.log.noteId) : undefined}
          onSave={onSave}
          onDelete={onDelete}
          onClose={() => setForm(null)}
          onSaved={(date) => {
            setMonth(monthFromKey(date));
            setSelectedDate(date);
          }}
        />
      )}
    </View>
  );
}
