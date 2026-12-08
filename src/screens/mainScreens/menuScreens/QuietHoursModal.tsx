import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Switch,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import AppDateTimePicker from '../../../components/AppDateTimePicker';
import ThreeDotsLoader from '../../../components/ThreeDotsLoader';
import type { QuietHoursSettings } from '../../../services/notificationServices';

export interface QuietHoursModalProps {
  visible: boolean;
  value: QuietHoursSettings;
  saving?: boolean;
  onClose: () => void;
  onSave: (next: QuietHoursSettings) => void;
}

/** "22:00" → Date today at 22:00 (for the picker). */
export const timeStringToDate = (time: string): Date => {
  const [h, m] = (time || '00:00').split(':').map(Number);
  const d = new Date();
  d.setHours(Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0, 0, 0);
  return d;
};

/** Date → "22:00" (24-hour, what the API expects). */
export const dateToTimeString = (date: Date): string =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/** "22:00" → "10:00 PM". */
export const formatQuietTime = (time: string): string => {
  const [h = 0, m = 0] = (time || '00:00').split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
};

type PickerTarget = 'start' | 'end' | null;

/**
 * MNU-03 · Quiet hours. During this window push notifications are held back;
 * they still land in the in-app Notifications list.
 */
export const QuietHoursModal: React.FC<QuietHoursModalProps> = ({
  visible,
  value,
  saving = false,
  onClose,
  onSave,
}) => {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<QuietHoursSettings>(value);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);

  // Start every opening from the saved values.
  useEffect(() => {
    if (visible) {
      setDraft(value);
      setPickerTarget(null);
    }
  }, [visible, value]);

  const isUnchanged =
    draft.enabled === value.enabled &&
    draft.start === value.start &&
    draft.end === value.end;

  const handleSave = () => {
    if (draft.start === draft.end) {
      Alert.alert('Quiet hours', 'Start and end time must be different.');
      return;
    }
    onSave(draft);
  };

  const renderTimeRow = (target: 'start' | 'end', label: string) => (
    <TouchableOpacity
      style={[styles.timeRow, !draft.enabled && styles.dimmed]}
      onPress={() => setPickerTarget(target)}
      disabled={!draft.enabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${formatQuietTime(draft[target])}`}
    >
      <Text style={styles.timeLabel}>{label}</Text>
      <View style={styles.timeValueWrap}>
        <Text style={styles.timeValue}>{formatQuietTime(draft[target])}</Text>
        <Feather name="chevron-right" size={18} color="#5D6C83" />
      </View>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableWithoutFeedback onPress={onClose} accessibilityLabel="Dismiss">
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>

        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
          <View style={styles.handle} />
          <Text style={styles.title}>Quiet hours</Text>
          <Text style={styles.subtitle}>
            No push notifications during these hours. They’ll still show up in your
            notifications list.
          </Text>

          <View style={styles.card}>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Quiet hours</Text>
              <Switch
                value={draft.enabled}
                onValueChange={(enabled) => setDraft((prev) => ({ ...prev, enabled }))}
                trackColor={{ false: '#1F3352', true: '#F0923A' }}
                thumbColor="#FFFFFF"
                ios_backgroundColor="#1F3352"
                accessibilityLabel="Quiet hours on or off"
              />
            </View>
            <View style={styles.divider} />
            {renderTimeRow('start', 'From')}
            <View style={styles.divider} />
            {renderTimeRow('end', 'To')}
          </View>

          <TouchableOpacity
            style={[styles.saveButton, (saving || isUnchanged) && styles.saveButtonDisabled]}
            onPress={handleSave}
            disabled={saving || isUnchanged}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Save quiet hours"
          >
            {saving ? (
              <ThreeDotsLoader color="#FFFFFF" size={6} middleSize={9} spacing={4} />
            ) : (
              <Text style={styles.saveText}>Save</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>

      <AppDateTimePicker
        visible={pickerTarget !== null}
        mode="time"
        date={timeStringToDate(pickerTarget ? draft[pickerTarget] : '22:00')}
        title={pickerTarget === 'start' ? 'Quiet hours start' : 'Quiet hours end'}
        minuteInterval={5}
        onConfirm={(date) => {
          const target = pickerTarget;
          setPickerTarget(null);
          if (target) {
            setDraft((prev) => ({ ...prev, [target]: dateToTimeString(date) }));
          }
        }}
        onCancel={() => setPickerTarget(null)}
      />
    </Modal>
  );
};

export default QuietHoursModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sheet: {
    backgroundColor: '#0B1A2F',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: '#1F3352',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#27384E',
    alignSelf: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    color: '#8A97AB',
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 16,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  switchLabel: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  timeLabel: {
    fontSize: 15,
    color: '#C8D1DC',
  },
  timeValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeValue: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
  dimmed: {
    opacity: 0.45,
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 16,
  },
  saveButton: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F0913A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveText: {
    fontSize: 16,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
  cancelButton: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#8A97AB',
  },
});
