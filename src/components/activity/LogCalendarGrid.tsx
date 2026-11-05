import { useAppTheme } from '@/lib/theme';
import { colorWithAlpha } from '@/lib/theme/palette';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { localDateKey } from '@/components/books/bookLogDates';
import { translate, useLocalization } from '@/lib/i18n';

type CalendarLog = { date: string; noteId?: string };

type LogCalendarGridProps<T extends CalendarLog> = {
  month: Date;
  logs: T[];
  loggedLabel?: string;
  selectedDate?: string;
  onChangeMonth: (month: Date) => void;
  onPressDate: (date: string) => void;
};

export function LogCalendarGrid<T extends CalendarLog>({
  month,
  logs,
  selectedDate,
  loggedLabel = 'reading logged',
  onChangeMonth,
  onPressDate,
}: LogCalendarGridProps<T>) {
  const { colors: themeColors } = useAppTheme();
  const { language } = useLocalization();
  const weekdays =
    language === 'pt' ? ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const locale = language === 'pt' ? 'pt-BR' : 'en-US';
  const byDate = useMemo(() => {
    const result = new Map<string, { date: string; noteId?: string }[]>();
    for (const log of logs) result.set(log.date, [...(result.get(log.date) ?? []), log]);
    return result;
  }, [logs]);
  const calendarWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const firstWeekday = language === 'pt' ? (calendarWeekday + 6) % 7 : calendarWeekday;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = localDateKey(new Date());
  const cells = Array.from(
    { length: Math.ceil((firstWeekday + days) / 7) * 7 },
    (_, index) => index - firstWeekday + 1
  );

  return (
    <View>
      <View className="flex-row mb-2">
        <Pressable
          onPress={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          accessibilityRole="button"
          accessibilityLabel={translate('Previous month')}
          hitSlop={10}
          className="h-12 items-start justify-center"
          style={{ width: '14.2857%' }}
        >
          <ChevronLeft size={18} color={themeColors.body} />
        </Pressable>
        <View className="items-center justify-center" style={{ width: '71.4286%' }}>
          <Text className="font-sans-semibold text-base text-theme-foreground">
            {month.toLocaleDateString(locale, {
              month: 'long',
              year: 'numeric',
            })}
          </Text>
        </View>

        <Pressable
          onPress={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          accessibilityRole="button"
          accessibilityLabel={translate('Next month')}
          hitSlop={10}
          className="h-12 items-end justify-center"
          style={{ width: '14.2857%' }}
        >
          <ChevronRight size={18} color={themeColors.body} />
        </Pressable>
      </View>

      <View className="flex-row mb-2">
        {weekdays.map((day, index) => (
          <Text
            key={index}
            className="flex-1 text-center font-sans-medium text-xs text-theme-muted"
          >
            {day}
          </Text>
        ))}
      </View>

      <View className="flex-row flex-wrap">
        {cells.map((day, index) => {
          if (day < 1 || day > days)
            return <View key={index} style={{ width: '14.2857%', height: 48 }} />;
          const key = localDateKey(new Date(month.getFullYear(), month.getMonth(), day));
          const dayLogs = byDate.get(key) ?? [];
          const hasNote = dayLogs.some((log) => log.noteId);
          const selected = key === selectedDate;
          const activityColor = dayLogs.length
            ? colorWithAlpha(themeColors.amber, '3D')
            : key < today
              ? themeColors.raised
              : themeColors.surface;
          return (
            <Pressable
              key={index}
              onPress={() => onPressDate(key)}
              accessibilityRole="button"
              accessibilityLabel={`${month.toLocaleDateString(locale, { month: 'long' })} ${day}${dayLogs.length ? `, ${translate(loggedLabel)}` : ''}${hasNote ? `, ${translate('note available')}` : ''}`}
              style={{ width: '14.2857%', height: 48, padding: 2 }}
            >
              <View
                style={{
                  backgroundColor: activityColor,
                  borderWidth: selected || dayLogs.length ? 1 : key === today ? 1 : 0,
                  borderColor:
                    selected || dayLogs.length
                      ? colorWithAlpha(themeColors.amber, 'A3')
                      : key === today
                        ? themeColors.foreground
                        : undefined,
                }}
                className="flex-1 overflow-hidden rounded-lg p-1"
              >
                <View className="flex-row items-start justify-between gap-0.5">
                  <Text
                    className={`font-sans-medium text-xs ${dayLogs.length || selected ? 'text-theme-foreground' : key < today ? 'text-theme-secondary' : 'text-theme-muted'}`}
                  >
                    {day}
                  </Text>
                  {dayLogs.length > 1 && (
                    <Text className="font-sans-semibold text-[9px] text-theme-foreground">
                      {dayLogs.length}
                    </Text>
                  )}
                </View>
                {hasNote && (
                  <View className="absolute bottom-1 left-1 h-1 w-1 rounded-full bg-theme-amber" />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
