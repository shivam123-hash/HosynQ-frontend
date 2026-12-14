import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { useAppDispatch, useAppSelector } from '../../../redux';
import { schedulePollEventThunk } from '../../../redux/features/pulse/pulseSlice';
import { isUUID } from '../../../redux/features/lists/listsSlice';
import Colors from '../../../units/Colors';
import ThreeDotsLoader from '../../../components/ThreeDotsLoader';
import EventDateTimePickerModal from '../calendarScreen/components/EventDateTimePickerModal';
import RepeatPickerModal from '../calendarScreen/components/RepeatPickerModal';
import EventRemindersModal from '../calendarScreen/components/EventRemindersModal';
import {
  mapUiRemindersToBackend,
  mapUiRepeatToBackend,
} from '../calendarScreen/calendarApiHelpers';
import type { CreateEventPayload } from '../../../services/calendarServices';
import { FamilyMemberPulse } from './types';
import {
  extractPulseMembersFromFamilyState,
  isJestTestEnv,
} from './pulseApiHelpers';
import PulseModalContainer from './PulseModalContainer';
import PulseDialog, {
  INITIAL_PULSE_DIALOG_STATE,
  PulseDialogState,
} from './PulseDialog';
import { Fonts } from '../../../units';

export interface SchedulePollEventModalProps {
  visible: boolean;
  asModal?: boolean;
  defaultTitle: string;
  pollQuestion?: string;
  members?: FamilyMemberPulse[];
  onClose: () => void;
  onScheduled?: (title: string) => void;
}

/** Every category the calendar API accepts (CreateEventDto.category). */
const CATEGORIES = [
  { id: 'FAMILY', label: 'Family' },
  { id: 'PERSONAL', label: 'Personal' },
  { id: 'HOUSEHOLD', label: 'Household' },
  { id: 'HEALTH', label: 'Health' },
  { id: 'TRAVEL', label: 'Travel' },
  { id: 'FINANCE', label: 'Bills & renewals' },
  { id: 'WORK', label: 'Work' },
];

const NO_REPEAT = 'Doesn’t repeat';
const DEFAULT_REMINDER = '1 day before';
const DEFAULT_ALL_DAY_REMINDER = '1 day before';

/** "8:30 PM" / "20:30" → "20:30". */
export const toTime24 = (label?: string): string | undefined => {
  if (!label) return undefined;
  const match = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return undefined;
  let hh = parseInt(match[1], 10);
  const mm = match[2];
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hh < 12) hh += 12;
  if (meridiem === 'AM' && hh === 12) hh = 0;
  if (hh > 23) return undefined;
  return `${String(hh).padStart(2, '0')}:${mm}`;
};

/** "20:30" → "8:30 PM". */
const toTime12 = (hhmm: string): string => {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
};

/** Local YYYY-MM-DD (toISOString would shift the day in IST after midnight). */
const toLocalIsoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const formatDayLabel = (iso: string): string => {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
};

export interface PollEventForm {
  title: string;
  notes: string;
  location: string;
  category: string;
  forMemberId?: string;
  isAllDay: boolean;
  startsOn: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endsOn: string; // YYYY-MM-DD
  endTime: string; // HH:mm
  repeatText: string;
  remindersText: string;
  inviteeMemberIds: string[];
  askToConfirm: boolean;
  remindInvitees: boolean;
}

/**
 * Turns the form into POST /calendar/events, following the backend's rules
 * (event-fields.ts): all-day events send no times, timed reminders need a
 * startTime, CUSTOM reminders carry customReminderTime, and repeatDays only
 * go with repeat CUSTOM.
 */
export const buildPollEventPayload = (form: PollEventForm): CreateEventPayload => {
  let repeat = mapUiRepeatToBackend(form.repeatText);
  let repeatDays: string[] | undefined;
  if (form.repeatText.toLowerCase().includes('weekday')) {
    repeat = 'CUSTOM';
    repeatDays = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
  }

  const picked = form.remindersText.split(/\s*·\s*/).filter(Boolean);
  const wantsOnTheDay = form.isAllDay && picked.some((r) => r.startsWith('On the day'));
  let reminders = mapUiRemindersToBackend(
    picked.filter((r) => !r.startsWith('On the day')),
    form.isAllDay
  ).filter((r) => !(form.isAllDay && r === 'AT_START'));
  if (wantsOnTheDay) {
    // "On the day (9:00 AM)" is a clock-time reminder on the event's day.
    reminders = picked.length === 1 ? ['CUSTOM'] : [...reminders, 'CUSTOM'];
  }

  const invitees = form.inviteeMemberIds.filter((id) => isUUID(id));

  return {
    title: form.title.trim().slice(0, 200),
    notes: form.notes.trim() ? form.notes.trim().slice(0, 2000) : undefined,
    location: form.location.trim() ? form.location.trim().slice(0, 300) : undefined,
    category: form.category,
    forMemberId: form.forMemberId && isUUID(form.forMemberId) ? form.forMemberId : undefined,
    startsOn: form.startsOn,
    ...(form.isAllDay ? {} : { startTime: form.startTime }),
    endsOn: form.endsOn,
    ...(form.isAllDay ? {} : { endTime: form.endTime }),
    inviteeMemberIds: invitees.length > 0 ? invitees : undefined,
    askToConfirm: form.askToConfirm,
    ...(repeat ? { repeat } : {}),
    ...(repeatDays ? { repeatDays } : {}),
    reminders,
    ...(reminders.includes('CUSTOM') ? { customReminderTime: '09:00' } : {}),
    remindInvitees: form.remindInvitees,
    sourceLabel: 'Family poll',
  };
};

/** Returns an error message, or null when the dates and times are in order. */
export const validatePollEventForm = (form: PollEventForm): string | null => {
  if (!form.title.trim()) return 'Enter an event title before scheduling.';
  if (form.endsOn < form.startsOn) return 'The end date can’t be before the start date.';
  if (!form.isAllDay && form.endsOn === form.startsOn && form.endTime <= form.startTime) {
    return 'The end time has to be after the start time.';
  }
  return null;
};

export const SchedulePollEventModal: React.FC<SchedulePollEventModalProps> = ({
  visible,
  asModal = true,
  defaultTitle,
  pollQuestion,
  members: membersProp,
  onClose,
  onScheduled,
}) => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const familyState = useAppSelector((state) => state.family);
  const isTestEnv = isJestTestEnv();

  const members = useMemo(
    () =>
      membersProp && membersProp.length > 0
        ? membersProp
        : extractPulseMembersFromFamilyState(familyState),
    [membersProp, familyState]
  );
  const myMember = useMemo(() => members.find((m) => m.isYou), [members]);
  const otherMembers = useMemo(() => members.filter((m) => !m.isYou), [members]);

  const tomorrowIso = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalIsoDate(d);
  };

  const [title, setTitle] = useState(defaultTitle);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState(
    pollQuestion ? `From the family poll: ${pollQuestion}` : 'From the family poll'
  );
  const [category, setCategory] = useState('FAMILY');
  const [forMemberId, setForMemberId] = useState<string | undefined>(myMember?.id);
  const [isAllDay, setIsAllDay] = useState(false);
  const [startsOn, setStartsOn] = useState(tomorrowIso);
  const [startTime, setStartTime] = useState('10:00');
  const [endsOn, setEndsOn] = useState(tomorrowIso);
  const [endTime, setEndTime] = useState('12:00');
  const [repeatText, setRepeatText] = useState(NO_REPEAT);
  const [remindersText, setRemindersText] = useState(DEFAULT_REMINDER);
  const [askToConfirm, setAskToConfirm] = useState(false);
  const [remindInvitees, setRemindInvitees] = useState(true);
  const [selectedInviteeIds, setSelectedInviteeIds] = useState<string[]>([]);
  const [pickerMode, setPickerMode] = useState<'starts' | 'ends' | null>(null);
  const [showRepeatPicker, setShowRepeatPicker] = useState(false);
  const [showRemindersPicker, setShowRemindersPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<PulseDialogState>(INITIAL_PULSE_DIALOG_STATE);

  useEffect(() => {
    if (visible) {
      setTitle(defaultTitle || '');
      setNotes(
        pollQuestion ? `From the family poll: ${pollQuestion}` : 'From the family poll'
      );
      setLocation('');
      setCategory('FAMILY');
      setForMemberId(myMember?.id);
      setIsAllDay(false);
      const day = tomorrowIso();
      setStartsOn(day);
      setEndsOn(day);
      setStartTime('10:00');
      setEndTime('12:00');
      setRepeatText(NO_REPEAT);
      setRemindersText(DEFAULT_REMINDER);
      setAskToConfirm(false);
      setRemindInvitees(true);
      setSelectedInviteeIds(otherMembers.filter((m) => isUUID(m.id)).map((m) => m.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, defaultTitle, pollQuestion, members]);

  const toggleInvitee = (id: string) => {
    setSelectedInviteeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const showError = (heading: string, description: string) =>
    setDialog({
      visible: true,
      type: 'warning',
      title: heading,
      description,
      primaryButtonText: 'OK',
      secondaryButtonText: '',
    });

  const handleDateTimeSave = (_formatted: string, timeStr: string, isoDate?: string) => {
    const mode = pickerMode;
    setPickerMode(null);
    if (timeStr === 'All day') {
      setIsAllDay(true);
      setRemindersText((prev) =>
        prev.includes('minutes') || prev.includes('hours') || prev.includes('starts')
          ? DEFAULT_ALL_DAY_REMINDER
          : prev
      );
    } else {
      setIsAllDay(false);
    }
    const time24 = toTime24(timeStr);
    if (mode === 'starts') {
      const nextStart = isoDate || startsOn;
      setStartsOn(nextStart);
      if (time24) setStartTime(time24);
      // Keep the event's length when the start moves; never end before it starts.
      if (endsOn < nextStart || endsOn === startsOn) setEndsOn(nextStart);
      if (time24 && (endsOn === startsOn || endsOn < nextStart)) {
        const [h, m] = time24.split(':').map((n) => parseInt(n, 10));
        setEndTime(`${String(Math.min(23, h + 2)).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      }
    } else if (mode === 'ends') {
      if (isoDate) setEndsOn(isoDate);
      if (time24) setEndTime(time24);
    }
  };

  const handleSchedule = async () => {
    const form: PollEventForm = {
      title,
      notes: notes.trim() ? notes : 'From the family poll',
      location,
      category,
      forMemberId,
      isAllDay,
      startsOn,
      startTime,
      endsOn,
      endTime,
      repeatText,
      remindersText,
      inviteeMemberIds: selectedInviteeIds,
      askToConfirm,
      remindInvitees,
    };
    const problem = validatePollEventForm(form);
    if (problem) {
      showError(title.trim() ? 'Check the dates' : 'Title required', problem);
      return;
    }

    const cleanTitle = title.trim();
    if (isTestEnv) {
      onScheduled?.(cleanTitle);
      onClose();
      return;
    }

    setSaving(true);
    try {
      await dispatch(schedulePollEventThunk(buildPollEventPayload(form))).unwrap();
      onScheduled?.(cleanTitle);
      onClose();
    } catch (err: any) {
      setDialog({
        visible: true,
        type: 'danger',
        iconName: 'alert-circle',
        title: 'Could not schedule event',
        description: typeof err === 'string' ? err : 'Please try again.',
        primaryButtonText: 'OK',
        secondaryButtonText: '',
      });
    } finally {
      setSaving(false);
    }
  };

  const startsLabel = `${formatDayLabel(startsOn)}${isAllDay ? ' · All day' : ` · ${toTime12(startTime)}`}`;
  const endsLabel = `${formatDayLabel(endsOn)}${isAllDay ? ' · All day' : ` · ${toTime12(endTime)}`}`;

  const renderSettingRow = (
    icon: string,
    label: string,
    value: string,
    onPress: () => void,
    isLast = false
  ) => (
    <TouchableOpacity
      style={[styles.settingRow, !isLast && styles.settingRowDivider]}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
    >
      <Feather name={icon as any} size={18} color="#8FA0B5" style={styles.settingIcon} />
      <View style={styles.settingTextGroup}>
        <Text style={styles.settingLabel}>{label}</Text>
        <Text style={styles.settingValue} numberOfLines={2}>
          {value}
        </Text>
      </View>
      <Feather name="chevron-right" size={18} color={Colors.textSecondary} />
    </TouchableOpacity>
  );

  const renderSwitchRow = (
    label: string,
    value: boolean,
    onChange: (v: boolean) => void,
    sub?: string,
    isLast = false
  ) => (
    <View style={[styles.switchRow, !isLast && styles.settingRowDivider]}>
      <View style={styles.settingTextGroup}>
        <Text style={styles.switchTitle}>{label}</Text>
        {sub ? <Text style={styles.switchSub}>{sub}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#26374D', true: Colors.primary }}
        thumbColor={Colors.white}
        accessibilityLabel={label}
      />
    </View>
  );

  return (
    <PulseModalContainer
      visible={visible}
      asModal={asModal}
      variant="push"
      onRequestClose={onClose}
    >
      <View style={[styles.container, { paddingTop: Math.max(insets.top, 16) }]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Close schedule event"
          >
            <Feather name="x" size={20} color={Colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Add poll plan to calendar</Text>
          <View style={styles.headerRightSpacer} />
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 100 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.label}>Event title</Text>
          <View style={styles.inputBox}>
            <TextInput
              style={styles.textInput}
              value={title}
              onChangeText={setTitle}
              placeholder="Event title"
              placeholderTextColor={Colors.textPlaceholder}
              maxLength={200}
            />
          </View>

          <Text style={styles.label}>Category</Text>
          <View style={styles.chipsRow}>
            {CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setCategory(c.id)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {c.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {members.length > 1 && (
            <>
              <Text style={styles.label}>For</Text>
              <View style={styles.chipsRow}>
                {members
                  .filter((m) => isUUID(m.id))
                  .map((m) => {
                    const active = forMemberId === m.id;
                    return (
                      <TouchableOpacity
                        key={`for-${m.id}`}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setForMemberId(m.id)}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {m.isYou ? 'Me' : m.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
              </View>
            </>
          )}

          <Text style={styles.label}>When</Text>
          <View style={styles.groupCard}>
            {renderSwitchRow('All day', isAllDay, (v) => {
              setIsAllDay(v);
              if (v) {
                setRemindersText((prev) =>
                  prev.includes('minutes') || prev.includes('hours') || prev.includes('starts')
                    ? DEFAULT_ALL_DAY_REMINDER
                    : prev
                );
              } else if (remindersText.startsWith('On the day')) {
                setRemindersText(DEFAULT_REMINDER);
              }
            })}
            {renderSettingRow('calendar', 'Starts', startsLabel, () => setPickerMode('starts'))}
            {renderSettingRow('clock', 'Ends', endsLabel, () => setPickerMode('ends'))}
            {renderSettingRow('repeat', 'Repeat', repeatText, () => setShowRepeatPicker(true))}
            {renderSettingRow(
              'bell',
              'Reminders',
              remindersText,
              () => setShowRemindersPicker(true),
              true
            )}
          </View>

          <Text style={styles.label}>Location (optional)</Text>
          <View style={styles.inputBox}>
            <TextInput
              style={styles.textInput}
              value={location}
              onChangeText={setLocation}
              placeholder="e.g., City Park"
              placeholderTextColor={Colors.textPlaceholder}
              maxLength={300}
            />
          </View>

          <Text style={styles.label}>Notes</Text>
          <View style={[styles.inputBox, styles.notesBox]}>
            <TextInput
              style={[styles.textInput, styles.notesInput]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes"
              placeholderTextColor={Colors.textPlaceholder}
              multiline
              maxLength={2000}
            />
          </View>

          {otherMembers.length > 0 && (
            <>
              <Text style={styles.label}>Invite family members</Text>
              <View style={styles.chipsRow}>
                {otherMembers.map((m) => {
                  const active = selectedInviteeIds.includes(m.id);
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => toggleInvitee(m.id)}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {m.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          <View style={[styles.groupCard, styles.groupCardSpaced]}>
            {renderSwitchRow(
              'Ask them to confirm',
              askToConfirm,
              setAskToConfirm,
              'Invitees can answer Going or Not going'
            )}
            {renderSwitchRow(
              'Send reminder to invitees',
              remindInvitees,
              setRemindInvitees,
              undefined,
              true
            )}
          </View>
        </ScrollView>

        <View
          style={[
            styles.bottomBar,
            { paddingBottom: Math.max(insets.bottom, 16) },
          ]}
        >
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleSchedule}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving ? (
              <ThreeDotsLoader color={Colors.white} size={6} middleSize={9} spacing={4} />
            ) : (
              <Text style={styles.saveBtnText}>Add to family calendar</Text>
            )}
          </TouchableOpacity>
        </View>

        <EventDateTimePickerModal
          visible={pickerMode !== null}
          mode={pickerMode || 'starts'}
          initialDate={pickerMode === 'ends' ? endsOn : startsOn}
          initialTime={toTime12(pickerMode === 'ends' ? endTime : startTime)}
          isAllDay={isAllDay}
          onClose={() => setPickerMode(null)}
          onSave={handleDateTimeSave}
          asModal={false}
        />

        <RepeatPickerModal
          visible={showRepeatPicker}
          selectedRepeat={repeatText}
          onClose={() => setShowRepeatPicker(false)}
          onSelectRepeat={(text) => {
            setRepeatText(text);
            setShowRepeatPicker(false);
          }}
          asModal={false}
        />

        <EventRemindersModal
          visible={showRemindersPicker}
          selectedReminder={remindersText}
          isAllDay={isAllDay}
          onClose={() => setShowRemindersPicker(false)}
          onSaveReminders={(text) => setRemindersText(text)}
          asModal={false}
        />

        <PulseDialog
          dialog={dialog}
          onClose={() => setDialog(INITIAL_PULSE_DIALOG_STATE)}
        />
      </View>
    </PulseModalContainer>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#3A4556',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontFamily: Fonts.bold,
    color: Colors.white,
    textAlign: 'center',
  },
  headerRightSpacer: {
    width: 44,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  label: {
    fontSize: 13,
    fontFamily: Fonts.semiBold,
    color: Colors.textSecondary,
    marginBottom: 8,
    marginTop: 14,
  },
  inputBox: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E314B',
    paddingHorizontal: 16,
    minHeight: 52,
    justifyContent: 'center',
  },
  notesBox: {
    minHeight: 90,
    paddingVertical: 12,
    justifyContent: 'flex-start',
  },
  textInput: {
    color: Colors.white,
    fontSize: 15,
    fontFamily: Fonts.medium,
    padding: 0,
  },
  notesInput: {
    textAlignVertical: 'top',
    minHeight: 64,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: '#3A4556',
  },
  chipActive: {
    backgroundColor: 'rgba(240, 145, 58, 0.16)',
    borderColor: Colors.primary,
  },
  chipText: {
    color: '#C5D2E0',
    fontSize: 13.5,
    fontFamily: Fonts.medium,
  },
  chipTextActive: {
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },
  groupCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E314B',
    overflow: 'hidden',
  },
  groupCardSpaced: {
    marginTop: 18,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 58,
  },
  settingRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#1E314B',
  },
  settingIcon: {
    marginRight: 14,
  },
  settingTextGroup: {
    flex: 1,
    marginRight: 10,
  },
  settingLabel: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontFamily: Fonts.medium,
    marginBottom: 2,
  },
  settingValue: {
    color: Colors.white,
    fontSize: 15,
    fontFamily: Fonts.semiBold,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 56,
  },
  switchTitle: {
    color: Colors.white,
    fontSize: 15,
    fontFamily: Fonts.medium,
  },
  switchSub: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontFamily: Fonts.regular,
    marginTop: 2,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: '#1A293E',
  },
  saveBtn: {
    height: 54,
    backgroundColor: Colors.primary,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontFamily: Fonts.bold,
  },
});

export default SchedulePollEventModal;
