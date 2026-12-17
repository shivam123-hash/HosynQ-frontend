import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Feather from '@react-native-vector-icons/feather';
import { Colors, Fonts, Typography } from '../../../units';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const toIso = (year: number, month: number, day: number) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export interface MultiDateCalendarProps {
  /** Picked days, YYYY-MM-DD. */
  selected: string[];
  /** Tapped a day that can be picked. */
  onToggle: (isoDate: string) => void;
  /** Days before this (YYYY-MM-DD) are greyed out and can't be picked. */
  minDate: string;
  /** The month shown first, YYYY-MM-DD; defaults to the first picked day or minDate. */
  initialMonth?: string;
}

interface Cell {
  key: string;
  iso: string;
  day: number;
  inMonth: boolean;
}

/** A month grid where several days can be picked (reminder dates). */
const MultiDateCalendar: React.FC<MultiDateCalendarProps> = ({
  selected,
  onToggle,
  minDate,
  initialMonth,
}) => {
  const start = initialMonth || [...selected].sort()[0] || minDate;
  const [year, setYear] = useState(Number(start.slice(0, 4)));
  const [month, setMonth] = useState(Number(start.slice(5, 7)) - 1);
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  const cells = useMemo<Cell[]>(() => {
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevDays = new Date(year, month, 0).getDate();
    const out: Cell[] = [];
    for (let i = firstWeekday - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevDays - i);
      out.push({ key: `p${i}`, iso: toIso(d.getFullYear(), d.getMonth(), d.getDate()), day: d.getDate(), inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      out.push({ key: `c${day}`, iso: toIso(year, month, day), day, inMonth: true });
    }
    let next = 1;
    while (out.length % 7 !== 0) {
      const d = new Date(year, month + 1, next);
      out.push({ key: `n${next}`, iso: toIso(d.getFullYear(), d.getMonth(), d.getDate()), day: d.getDate(), inMonth: false });
      next++;
    }
    return out;
  }, [year, month]);

  const canGoBack = toIso(year, month, 1) > minDate.slice(0, 8) + '01';

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  return (
    <View style={styles.card} testID="reminder-date-calendar">
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={[styles.chevronBtn, !canGoBack && styles.chevronDisabled]}
          onPress={() => canGoBack && shiftMonth(-1)}
          disabled={!canGoBack}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
        >
          <Feather name="chevron-left" size={20} color={Colors.textLightMutedAlt} />
        </TouchableOpacity>
        <Text style={styles.monthTitle}>{`${MONTH_NAMES[month]} ${year}`}</Text>
        <TouchableOpacity
          style={styles.chevronBtn}
          onPress={() => shiftMonth(1)}
          accessibilityRole="button"
          accessibilityLabel="Next month"
        >
          <Feather name="chevron-right" size={20} color={Colors.textLightMutedAlt} />
        </TouchableOpacity>
      </View>

      <View style={styles.weekRow}>
        {WEEKDAY_HEADERS.map((letter, i) => (
          <Text key={i} style={styles.weekText}>
            {letter}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((cell) => {
          const isPast = cell.iso < minDate;
          const isPicked = selectedSet.has(cell.iso);
          const isToday = cell.iso === minDate;
          return (
            <TouchableOpacity
              key={cell.key}
              style={styles.dayCell}
              disabled={isPast}
              onPress={() => {
                if (!cell.inMonth) {
                  setYear(Number(cell.iso.slice(0, 4)));
                  setMonth(Number(cell.iso.slice(5, 7)) - 1);
                }
                onToggle(cell.iso);
              }}
              activeOpacity={0.7}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isPicked, disabled: isPast }}
              accessibilityLabel={`Remind on ${cell.iso}`}
            >
              <View
                style={[
                  styles.dayCircle,
                  !isPicked && isToday && styles.todayCircle,
                  isPicked && styles.pickedCircle,
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    (!cell.inMonth || isPast) && styles.mutedDayText,
                    isPicked && styles.pickedDayText,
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
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    padding: 14,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  chevronBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chevronDisabled: {
    opacity: 0.3,
  },
  monthTitle: {
    fontSize: Typography.size.subtitle,
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekText: {
    flex: 1,
    textAlign: 'center',
    fontSize: Typography.size.caption,
    fontFamily: Fonts.semiBold,
    color: Colors.textSecondaryMuted,
  },
  grid: {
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
    justifyContent: 'center',
    alignItems: 'center',
  },
  todayCircle: {
    borderWidth: 1.5,
    borderColor: Colors.borderSlate,
  },
  pickedCircle: {
    backgroundColor: Colors.primary,
  },
  dayText: {
    fontSize: Typography.size.body,
    fontFamily: Fonts.semiBold,
    color: Colors.white,
  },
  mutedDayText: {
    color: Colors.textPlaceholder,
  },
  pickedDayText: {
    color: Colors.background,
    fontFamily: Fonts.bold,
  },
});

export default MultiDateCalendar;
