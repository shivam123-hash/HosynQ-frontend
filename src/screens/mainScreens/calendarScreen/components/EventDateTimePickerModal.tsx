import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Modal,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { AppDateTimePicker, parseDateTimeString, CommonBtn } from '../../../../components';
import { Colors, Fonts, Typography } from '../../../../units';

export interface EventDateTimePickerModalProps {
  visible: boolean;
  mode: 'starts' | 'ends';
  initialDate?: string; // e.g. "Fri, 30 Oct" or "2026-11-28"
  initialTime?: string; // e.g. "10:00 AM"
  isAllDay?: boolean;
  onClose: () => void;
  onSave: (dateFormatted: string, timeString: string, isoDate?: string) => void;
  asModal?: boolean;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const QUICK_TIMES = ['9:00 AM', '12:00 PM', '3:00 PM', '6:00 PM'];

const isTestEnv =
  typeof (globalThis as any).process !== 'undefined' &&
  (globalThis as any).process?.env?.NODE_ENV === 'test';

const getAppToday = (): Date => {
  if (isTestEnv) {
    return new Date(2026, 9, 30);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const parseInitialDate = (dateStr?: string): Date => {
  const today = getAppToday();
  if (!dateStr) return today;

  const s = dateStr.toLowerCase().trim();
  if (s === 'today' || s.includes('today')) {
    return today;
  }
  if (s === 'tomorrow' || s.includes('tomorrow')) {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return d;
  }
  if (s.includes('weekend')) {
    const d = new Date(today);
    const daysUntilSat = (6 - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate() + daysUntilSat);
    return d;
  }

  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return new Date(
      parseInt(isoMatch[1], 10),
      parseInt(isoMatch[2], 10) - 1,
      parseInt(isoMatch[3], 10)
    );
  }

  for (let m = 0; m < 12; m++) {
    const shortName = MONTHS_SHORT[m].toLowerCase();
    const fullName = MONTH_NAMES[m].toLowerCase();
    if (s.includes(shortName) || s.includes(fullName)) {
      const match = s.match(/\b(\d{1,2})\b/);
      const day = match ? parseInt(match[1], 10) : 1;
      const yearMatch = s.match(/\b(20\d\d)\b/);
      const year = yearMatch ? parseInt(yearMatch[1], 10) : today.getFullYear();
      return new Date(year, m, day);
    }
  }

  return today;
};

const parseInitialTime = (timeStr?: string): { hour: number; minute: string; period: 'AM' | 'PM' } => {
  if (!timeStr || timeStr === 'All day') {
    return { hour: 10, minute: '00', period: 'AM' };
  }
  const match = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (match) {
    let h = parseInt(match[1], 10);
    const m = match[2];
    let p = (match[3] || 'AM').toUpperCase() as 'AM' | 'PM';
    if (h === 0) {
      h = 12;
      p = 'AM';
    } else if (h > 12) {
      h = h - 12;
      p = 'PM';
    }
    const validMinutes = ['00', '15', '30', '45'];
    const closestMinute = validMinutes.includes(m) ? m : '00';
    return { hour: h, minute: closestMinute, period: p };
  }
  return { hour: 10, minute: '00', period: 'AM' };
};

const formatDisplayDate = (d: Date): string => {
  const dayName = DAYS_SHORT[d.getDay()];
  const dayNum = d.getDate();
  const monthName = MONTHS_SHORT[d.getMonth()];
  return `${dayName}, ${dayNum} ${monthName}`;
};

const isSameDay = (d1: Date, d2: Date): boolean => {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
};

interface CalendarCell {
  key: string;
  year: number;
  month: number;
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
}

export const EventDateTimePickerModal: React.FC<EventDateTimePickerModalProps> = ({
  visible,
  mode,
  initialDate,
  initialTime,
  isAllDay = false,
  onClose,
  onSave,
  asModal = false,
}) => {
  const insets = useSafeAreaInsets();

  const [selectedDate, setSelectedDate] = useState<Date>(() =>
    parseInitialDate(initialDate)
  );
  const [displayedYear, setDisplayedYear] = useState<number>(() =>
    parseInitialDate(initialDate).getFullYear()
  );
  const [displayedMonth, setDisplayedMonth] = useState<number>(() =>
    parseInitialDate(initialDate).getMonth()
  );

  const [selectedTimeStr, setSelectedTimeStr] = useState<string>(() =>
    initialTime && initialTime !== 'All day' ? initialTime : '10:00 AM',
  );
  const [allDay, setAllDay] = useState<boolean>(Boolean(isAllDay));
  const [isTimePickerVisible, setIsTimePickerVisible] = useState<boolean>(false);

  // Sync state when modal becomes visible
  useEffect(() => {
    if (visible) {
      const parsed = parseInitialDate(initialDate);
      setSelectedDate(parsed);
      setDisplayedYear(parsed.getFullYear());
      setDisplayedMonth(parsed.getMonth());
      setAllDay(Boolean(isAllDay));
      setSelectedTimeStr(
        initialTime && initialTime !== 'All day' ? initialTime : '10:00 AM',
      );
      setIsTimePickerVisible(false);
    }
  }, [visible, initialDate, initialTime, isAllDay]);

  const todayDate = useMemo(() => getAppToday(), [visible]);
  const tomorrowDate = useMemo(() => {
    const d = getAppToday();
    d.setDate(d.getDate() + 1);
    return d;
  }, [visible]);
  const weekendDate = useMemo(() => {
    const d = getAppToday();
    const daysUntilSat = (6 - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate() + daysUntilSat);
    return d;
  }, [visible]);

  const isSelectedToday = isSameDay(selectedDate, todayDate);
  const isSelectedTomorrow = isSameDay(selectedDate, tomorrowDate);
  const isSelectedWeekend = isSameDay(selectedDate, weekendDate);
  const isPresetSelected = isSelectedToday || isSelectedTomorrow || isSelectedWeekend;

  const selectQuickDate = (d: Date) => {
    setSelectedDate(d);
    setDisplayedMonth(d.getMonth());
    setDisplayedYear(d.getFullYear());
  };

  // Month navigation
  const handlePrevMonth = useCallback(() => {
    if (displayedMonth === 0) {
      setDisplayedMonth(11);
      setDisplayedYear((y) => y - 1);
    } else {
      setDisplayedMonth((m) => m - 1);
    }
  }, [displayedMonth]);

  const handleNextMonth = useCallback(() => {
    if (displayedMonth === 11) {
      setDisplayedMonth(0);
      setDisplayedYear((y) => y + 1);
    } else {
      setDisplayedMonth((m) => m + 1);
    }
  }, [displayedMonth]);

  // Calendar cells matrix
  const calendarCells = useMemo<CalendarCell[]>(() => {
    const firstDay = new Date(displayedYear, displayedMonth, 1);
    const startDayOfWeek = (firstDay.getDay() + 6) % 7; // Mon=0..Sun=6
    const daysInMonth = new Date(displayedYear, displayedMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(displayedYear, displayedMonth, 0).getDate();

    const cells: CalendarCell[] = [];

    // Preceding days
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const prevYear = displayedMonth === 0 ? displayedYear - 1 : displayedYear;
      const prevMonth = displayedMonth === 0 ? 11 : displayedMonth - 1;
      const cellDate = new Date(prevYear, prevMonth, day);
      cells.push({
        key: `prev-${prevYear}-${prevMonth}-${day}`,
        year: prevYear,
        month: prevMonth,
        day,
        isCurrentMonth: false,
        isToday: isSameDay(cellDate, todayDate),
        isSelected: isSameDay(cellDate, selectedDate),
      });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const cellDate = new Date(displayedYear, displayedMonth, day);
      cells.push({
        key: `curr-${displayedYear}-${displayedMonth}-${day}`,
        year: displayedYear,
        month: displayedMonth,
        day,
        isCurrentMonth: true,
        isToday: isSameDay(cellDate, todayDate),
        isSelected: isSameDay(cellDate, selectedDate),
      });
    }

    // Trailing days to fill standard 5/6 week grid
    const totalFilled = cells.length;
    const remaining = totalFilled <= 35 ? 35 - totalFilled : 42 - totalFilled;
    for (let day = 1; day <= remaining; day++) {
      const nextYear = displayedMonth === 11 ? displayedYear + 1 : displayedYear;
      const nextMonth = displayedMonth === 11 ? 0 : displayedMonth + 1;
      const cellDate = new Date(nextYear, nextMonth, day);
      cells.push({
        key: `next-${nextYear}-${nextMonth}-${day}`,
        year: nextYear,
        month: nextMonth,
        day,
        isCurrentMonth: false,
        isToday: isSameDay(cellDate, todayDate),
        isSelected: isSameDay(cellDate, selectedDate),
      });
    }

    return cells;
  }, [displayedYear, displayedMonth, selectedDate, todayDate]);

  const handleDayPress = useCallback((cell: CalendarCell) => {
    const newDate = new Date(cell.year, cell.month, cell.day);
    setSelectedDate(newDate);
    if (cell.month !== displayedMonth || cell.year !== displayedYear) {
      setDisplayedMonth(cell.month);
      setDisplayedYear(cell.year);
    }
  }, [displayedMonth, displayedYear]);

  const handleQuickTimePress = (timeString: string) => {
    setSelectedTimeStr(timeString);
    setAllDay(false);
    setIsTimePickerVisible(false);
  };

  const handleConfirmCustomTime = (pickedDate: Date) => {
    setIsTimePickerVisible(false);
    let hours = pickedDate.getHours();
    const minutes = pickedDate.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const strMinutes = minutes < 10 ? `0${minutes}` : `${minutes}`;
    setSelectedTimeStr(`${hours}:${strMinutes} ${ampm}`);
    setAllDay(false);
  };

  const handleDone = () => {
    const formattedDate = formatDisplayDate(selectedDate);
    const isoDate = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
    onSave(formattedDate, allDay ? 'All day' : selectedTimeStr, isoDate);
    onClose();
  };

  if (!visible) return null;

  const content = (
    <View style={styles.overlay}>
      <TouchableOpacity
        style={styles.backdrop}
        onPress={handleDone}
        activeOpacity={1}
        accessibilityRole="button"
        accessibilityLabel="Dismiss date time picker"
      />

      <View
        style={[
          styles.sheetContainer,
          { paddingBottom: Math.max(insets.bottom, 16) + 16 },
        ]}
      >
        {/* Top Handle */}
        <View style={styles.handle} />

        {/* Centered Title matching "When is it due?" */}
        <Text style={styles.sheetTitle}>
          {mode === 'starts' ? 'Starts' : 'Ends'}
        </Text>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Quick Date Chips matching "When is it due?" */}
          <View style={styles.quickDateChipsContainer}>
            <View style={styles.quickDateChipsRow}>
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  isSelectedToday && styles.quickChipSelected,
                ]}
                onPress={() => selectQuickDate(todayDate)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Today"
              >
                <Text
                  style={[
                    styles.quickChipText,
                    isSelectedToday && styles.quickChipTextSelected,
                  ]}
                >
                  Today
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.quickChip,
                  isSelectedTomorrow && styles.quickChipSelected,
                ]}
                onPress={() => selectQuickDate(tomorrowDate)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Tomorrow"
              >
                <Text
                  style={[
                    styles.quickChipText,
                    isSelectedTomorrow && styles.quickChipTextSelected,
                  ]}
                >
                  Tomorrow
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.quickChip,
                  isSelectedWeekend && styles.quickChipSelected,
                ]}
                onPress={() => selectQuickDate(weekendDate)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="This weekend"
              >
                <Text
                  style={[
                    styles.quickChipText,
                    isSelectedWeekend && styles.quickChipTextSelected,
                  ]}
                >
                  This weekend
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.selectedDatePillRow}>
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  !isPresetSelected && styles.quickChipSelected,
                ]}
                onPress={() => selectQuickDate(selectedDate)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={formatDisplayDate(selectedDate)}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    !isPresetSelected && styles.quickChipTextSelected,
                  ]}
                >
                  {formatDisplayDate(selectedDate)}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Interactive Calendar Card */}
          <View style={styles.calendarCard}>
            {/* Header with Month / Year and Chevrons */}
            <View style={styles.calendarHeaderRow}>
              <TouchableOpacity
                style={styles.chevronBtn}
                onPress={handlePrevMonth}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
              >
                <Feather name="chevron-left" size={20} color={Colors.textLightMutedAlt} />
              </TouchableOpacity>

              <Text style={styles.monthTitle}>
                {`${MONTH_NAMES[displayedMonth]} ${displayedYear}`}
              </Text>

              <TouchableOpacity
                style={styles.chevronBtn}
                onPress={handleNextMonth}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Next month"
              >
                <Feather name="chevron-right" size={20} color={Colors.textLightMutedAlt} />
              </TouchableOpacity>
            </View>

            {/* Day of Week Labels (M T W T F S S) */}
            <View style={styles.weekHeadersRow}>
              {WEEKDAY_HEADERS.map((letter, idx) => (
                <Text key={idx} style={styles.weekHeaderText}>
                  {letter}
                </Text>
              ))}
            </View>

            {/* Dynamic Days Grid */}
            <View style={styles.daysGrid}>
              {calendarCells.map((cell) => {
                return (
                  <TouchableOpacity
                    key={cell.key}
                    style={styles.dayCell}
                    onPress={() => handleDayPress(cell)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`${cell.day} ${MONTH_NAMES[cell.month]} ${cell.year}`}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        !cell.isSelected && cell.isToday && styles.todayCircle,
                        cell.isSelected && styles.selectedDayCircle,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          !cell.isCurrentMonth && styles.otherMonthDayText,
                          cell.isSelected && styles.selectedDayText,
                        ]}
                      >
                        {cell.day}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* TIME Section matching "When is it due?" */}
          <Text style={styles.sectionHeader}>TIME</Text>

          <View style={styles.quickTimeGridRow}>
            <TouchableOpacity
              style={[
                styles.quickTimeChip,
                !allDay && selectedTimeStr === '9:00 AM' && styles.quickChipSelected,
                allDay && styles.chipDisabled,
              ]}
              onPress={() => handleQuickTimePress('9:00 AM')}
              disabled={allDay}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Morning 9:00 AM"
            >
              <Text
                style={[
                  styles.quickChipText,
                  !allDay && selectedTimeStr === '9:00 AM' && styles.quickChipTextSelected,
                  allDay && styles.chipDisabledText,
                ]}
              >
                Morning 9:00
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.quickTimeChip,
                !allDay && selectedTimeStr === '2:00 PM' && styles.quickChipSelected,
                allDay && styles.chipDisabled,
              ]}
              onPress={() => handleQuickTimePress('2:00 PM')}
              disabled={allDay}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Afternoon 2:00 PM"
            >
              <Text
                style={[
                  styles.quickChipText,
                  !allDay && selectedTimeStr === '2:00 PM' && styles.quickChipTextSelected,
                  allDay && styles.chipDisabledText,
                ]}
              >
                Afternoon 2:00
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.quickTimeGridRow}>
            <TouchableOpacity
              style={[
                styles.quickTimeChip,
                !allDay && selectedTimeStr === '6:00 PM' && styles.quickChipSelected,
                allDay && styles.chipDisabled,
              ]}
              onPress={() => handleQuickTimePress('6:00 PM')}
              disabled={allDay}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Evening 6:00 PM"
            >
              <Text
                style={[
                  styles.quickChipText,
                  !allDay && selectedTimeStr === '6:00 PM' && styles.quickChipTextSelected,
                  allDay && styles.chipDisabledText,
                ]}
              >
                Evening 6:00
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.quickTimeChip,
                !allDay &&
                  selectedTimeStr !== '9:00 AM' &&
                  selectedTimeStr !== '2:00 PM' &&
                  selectedTimeStr !== '6:00 PM' &&
                  styles.quickChipSelected,
                allDay && styles.chipDisabled,
              ]}
              onPress={() => {
                setAllDay(false);
                setIsTimePickerVisible(true);
              }}
              disabled={allDay}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Pick a time"
            >
              <Text
                style={[
                  styles.quickChipText,
                  !allDay &&
                    selectedTimeStr !== '9:00 AM' &&
                    selectedTimeStr !== '2:00 PM' &&
                    selectedTimeStr !== '6:00 PM' &&
                    styles.quickChipTextSelected,
                  allDay && styles.chipDisabledText,
                ]}
              >
                {!allDay &&
                selectedTimeStr !== '9:00 AM' &&
                selectedTimeStr !== '2:00 PM' &&
                selectedTimeStr !== '6:00 PM'
                  ? selectedTimeStr
                  : 'Pick a time'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Toggle: All day */}
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>All day</Text>
            <Switch
              value={allDay}
              onValueChange={setAllDay}
              trackColor={{ false: Colors.borderMutedAlt, true: Colors.primary }}
              thumbColor={Colors.white}
            />
          </View>

          {/* Done Button */}
          <CommonBtn
            title="Done"
            onPress={handleDone}
            backgroundColor={Colors.primary}
            height={52}
            borderRadius={26}
            marginTop={24}
            fontSize={16}
          />
        </ScrollView>
      </View>

      {/* Native Wheel Time Picker */}
      <AppDateTimePicker
        visible={isTimePickerVisible}
        mode="time"
        title="Pick a time"
        confirmText="Confirm"
        cancelText="Cancel"
        theme="dark"
        buttonColor={Colors.primary}
        dividerColor={Colors.borderBold}
        date={parseDateTimeString(selectedTimeStr, 'time')}
        onConfirm={handleConfirmCustomTime}
        onCancel={() => setIsTimePickerVisible(false)}
      />
    </View>
  );

  if (asModal) {
    return (
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={handleDone}
      >
        {content}
      </Modal>
    );
  }

  return content;
};

export default EventDateTimePickerModal;

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  sheetContainer: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
    paddingTop: 12,
    paddingHorizontal: 20,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderMutedAlt,
    alignSelf: 'center',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: Typography.size.titleLarge,
    fontFamily: Fonts.bold,
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 16,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  calendarCard: {
    backgroundColor: Colors.transparent,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    padding: 14,
    marginBottom: 16,
  },
  calendarHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  monthTitle: {
    fontSize: Typography.size.subtitle,
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
  chevronBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  weekHeadersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  weekHeaderText: {
    flex: 1,
    textAlign: 'center',
    fontSize: Typography.size.caption,
    fontFamily: Fonts.semiBold,
    color: Colors.textSecondaryMuted,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 1,
  },
  dayCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: 'transparent',
    borderWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  todayCircle: {
    borderWidth: 1.5,
    borderColor: Colors.borderSlate,
  },
  selectedDayCircle: {
    backgroundColor: Colors.primary,
  },
  dayText: {
    fontSize: Typography.size.body,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
  },
  otherMonthDayText: {
    color: Colors.textPlaceholder,
  },
  selectedDayText: {
    color: Colors.background,
    fontFamily: Fonts.bold,
  },
  sectionHeader: {
    fontSize: Typography.size.captionSmall,
    fontFamily: Fonts.bold,
    letterSpacing: 1.2,
    color: Colors.textSecondaryMuted,
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  quickDateChipsContainer: {
    marginBottom: 16,
  },
  quickDateChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  selectedDatePillRow: {
    flexDirection: 'row',
  },
  quickChip: {
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    backgroundColor: Colors.transparent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickChipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  quickChipText: {
    fontSize: Typography.size.body,
    fontFamily: Fonts.semiBold,
    color: Colors.textLightMutedAlt,
  },
  quickChipTextSelected: {
    color: Colors.background,
    fontFamily: Fonts.bold,
  },
  quickTimeGridRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  quickTimeChip: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    backgroundColor: Colors.transparent,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipDisabled: {
    opacity: 0.4,
  },
  chipDisabledText: {
    color: Colors.textSecondaryMuted,
  },
  pickTimeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#16283E',
    borderWidth: 1,
    borderColor: '#1F3352',
    marginBottom: 16,
  },
  timePickerCard: {
    backgroundColor: '#0B1726',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 14,
    marginBottom: 16,
  },
  timePickerSubLabel: {
    fontSize: 11,
    fontFamily: 'Roboto-SemiBold',
    color: '#8A97AB',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timePickerScrollRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 14,
  },
  hourPill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#16283E',
    borderWidth: 1,
    borderColor: '#1F3352',
    justifyContent: 'center',
    alignItems: 'center',
  },
  minutePeriodRow: {
    flexDirection: 'row',
    gap: 16,
  },
  minuteColumn: {
    flex: 2,
  },
  periodColumn: {
    flex: 1,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  minutePeriodPill: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#16283E',
    borderWidth: 1,
    borderColor: '#1F3352',
    justifyContent: 'center',
    alignItems: 'center',
  },
  timePillActive: {
    backgroundColor: '#F0913A',
    borderColor: '#F0913A',
  },
  timePillText: {
    fontSize: 13,
    fontFamily: 'Roboto-SemiBold',
    color: '#CAD4DF',
  },
  timePillTextActive: {
    color: '#FFFFFF',
    fontFamily: 'Roboto-Bold',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    marginBottom: 10,
  },
  switchLabel: {
    fontSize: Typography.size.subtitle,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
  },
  doneBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F0913A',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  doneBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
});
