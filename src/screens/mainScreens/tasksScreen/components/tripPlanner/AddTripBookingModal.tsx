import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Modal,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import Ionicons from '@react-native-vector-icons/ionicons';
import {
  BookingKind,
  BookingStatus,
  BookingUploadFile,
  MAX_BOOKING_FILES,
  TripBookingFile,
} from '../../../../../services/tripServices';
import AppCalendarDatePickerModal from '../../../../../components/AppCalendarDatePickerModal';
import AppImagePickerBottomSheet, {
  SelectedImage,
} from '../../../../../components/AppImagePickerBottomSheet';
import { BOOKING_KIND_OPTIONS, BOOKING_PLACEHOLDERS } from './tripConstants';
import { addDaysIso, formatShortDateLabel, toIsoDateString } from './tripApiHelpers';
import TripDialog, { INITIAL_TRIP_DIALOG_STATE, TripDialogState } from './TripDialog';
import { Colors, Fonts, Typography } from '../../../../../units';
import ThreeDotsLoader from '../../../../../components/ThreeDotsLoader';

export interface AddTripBookingModalProps {
  visible: boolean;
  tripStartsOn?: string | null;
  /** Reminders cannot be after the trip ends (the backend refuses them). */
  tripEndsOn?: string | null;
  saving?: boolean;
  initialValues?: {
    id?: string;
    kind?: BookingKind;
    title?: string;
    details?: string;
    status?: BookingStatus;
    remindOns?: string[];
    /** Files already on the booking (edit). */
    files?: TripBookingFile[];
  } | null;
  onClose: () => void;
  onSave: (payload: {
    kind: BookingKind;
    title: string;
    details?: string;
    status: BookingStatus;
    /** Reminder days, YYYY-MM-DD, earliest first; [] for none. */
    remindOns: string[];
    /** Newly picked photos. */
    files: BookingUploadFile[];
    /** Ids of attached files the user removed (edit only). */
    removeFileIds: string[];
  }) => Promise<void> | void;
}

/** The backend keeps at most this many reminder days per booking. */
export const MAX_BOOKING_REMINDERS = 10;
const sortedDays = (days: string[]) => [...new Set(days)].sort();

const isImageFile = (file: TripBookingFile) => {
  const format = String(file.fileFormat || '').toLowerCase();
  if (format) return format !== 'pdf';
  return !/\.pdf$/i.test(String(file.fileName || ''));
};

const getKindIcon = (
  kind: BookingKind
): 'train-outline' | 'airplane-outline' | 'bus-outline' | 'car-outline' | 'bed-outline' | 'document-text-outline' | 'bookmark-outline' => {
  switch (kind) {
    case 'TRAIN':
      return 'train-outline';
    case 'FLIGHT':
      return 'airplane-outline';
    case 'BUS':
      return 'bus-outline';
    case 'CAB':
      return 'car-outline';
    case 'HOTEL':
      return 'bed-outline';
    case 'DOCUMENT':
      return 'document-text-outline';
    default:
      return 'bookmark-outline';
  }
};

export const AddTripBookingModal: React.FC<AddTripBookingModalProps> = ({
  visible,
  tripStartsOn,
  tripEndsOn,
  saving = false,
  initialValues,
  onClose,
  onSave,
}) => {
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<BookingKind>(initialValues?.kind || 'TRAIN');
  const [title, setTitle] = useState(initialValues?.title || '');
  const [details, setDetails] = useState(initialValues?.details || '');
  const [status, setStatus] = useState<BookingStatus>(initialValues?.status || 'PENDING');
  const [remindOns, setRemindOns] = useState<string[]>(sortedDays(initialValues?.remindOns || []));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dialog, setDialog] = useState<TripDialogState>(INITIAL_TRIP_DIALOG_STATE);
  const [newFiles, setNewFiles] = useState<BookingUploadFile[]>([]);
  const [removedFileIds, setRemovedFileIds] = useState<string[]>([]);
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);

  const keptFiles = (initialValues?.files || []).filter((f) => !removedFileIds.includes(f.id));
  const totalFiles = keptFiles.length + newFiles.length;
  const canAddFile = totalFiles < MAX_BOOKING_FILES;

  const handlePickPhoto = (image: SelectedImage) => {
    if (!image?.path) return;
    setNewFiles((prev) =>
      prev.length + keptFiles.length >= MAX_BOOKING_FILES
        ? prev
        : [
            ...prev,
            {
              uri: image.path,
              name: image.fileName || `booking-${Date.now()}.jpg`,
              type: image.mime || 'image/jpeg',
            },
          ]
    );
  };

  useEffect(() => {
    if (visible) {
      setKind(initialValues?.kind || 'TRAIN');
      setTitle(initialValues?.title || '');
      setDetails(initialValues?.details || '');
      setStatus(initialValues?.status || 'PENDING');
      setRemindOns(sortedDays(initialValues?.remindOns || []));
      setShowDatePicker(false);
      setNewFiles([]);
      setRemovedFileIds([]);
    }
  }, [visible, initialValues]);

  const todayIso = toIsoDateString(new Date());
  const quickReminders = [
    { label: 'No reminder', value: '' },
    { label: 'Today', value: todayIso },
    { label: 'In 3 days', value: addDaysIso(todayIso, 3) },
    ...(tripStartsOn && tripStartsOn > todayIso
      ? [{ label: '2 days before trip', value: addDaysIso(tripStartsOn, -2) >= todayIso ? addDaysIso(tripStartsOn, -2) : todayIso }]
      : []),
  ];

  const handleSubmit = async () => {
    const cleanTitle = title.trim();
    const showWarning = (warnTitle: string, warnDesc: string) =>
      setDialog({
        visible: true,
        type: 'warning',
        title: warnTitle,
        description: warnDesc,
        primaryButtonText: 'OK',
        secondaryButtonText: '',
      });

    if (!cleanTitle) {
      showWarning('Title required', 'Please enter a title (up to 60 characters).');
      return;
    }
    const days = remindOns;
    if (days.some((d) => d < todayIso)) {
      showWarning('Invalid reminder date', 'Reminder dates cannot be in the past. Remove the old ones.');
      return;
    }

    await onSave({
      kind,
      title: cleanTitle.slice(0, 60),
      details: details.trim() ? details.trim().slice(0, 120) : undefined,
      status,
      remindOns: days,
      files: newFiles,
      removeFileIds: removedFileIds,
    });
  };

  const toggleDay = (day: string) => {
    setRemindOns((prev) => {
      if (prev.includes(day)) return prev.filter((d) => d !== day);
      if (prev.length >= MAX_BOOKING_REMINDERS) return prev;
      return sortedDays([...prev, day]);
    });
  };

  // The picker: today up to the trip's last day (or 5 years ahead, the backend's limit).
  const pickerMin = new Date(`${todayIso}T00:00:00`);
  const pickerMax = (() => {
    if (tripEndsOn && /^\d{4}-\d{2}-\d{2}/.test(tripEndsOn) && tripEndsOn.slice(0, 10) >= todayIso) {
      return new Date(`${tripEndsOn.slice(0, 10)}T00:00:00`);
    }
    const max = new Date(pickerMin);
    max.setFullYear(max.getFullYear() + 5);
    return max;
  })();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.container,
          { paddingTop: insets.top, paddingBottom: insets.bottom || 16 },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.circleBtn}
            onPress={onClose}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Feather name="chevron-left" size={24} color={Colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {initialValues?.id ? 'Edit booking' : 'Add booking'}
          </Text>
          <View style={styles.headerPlaceholder} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Kind Chips */}
          <Text style={styles.fieldLabel}>CATEGORY</Text>
          <View style={styles.chipWrap}>
            {BOOKING_KIND_OPTIONS.map((opt) => {
              const active = kind === opt.kind;
              return (
                <TouchableOpacity
                  key={opt.kind}
                  style={[styles.kindChip, active && styles.kindChipActive]}
                  onPress={() => setKind(opt.kind)}
                  activeOpacity={0.75}
                >
                  <Ionicons
                    name={getKindIcon(opt.kind)}
                    size={15}
                    color={active ? Colors.background : Colors.textLightMutedAlt}
                    style={{ marginRight: 6 }}
                  />
                  <Text
                    style={[
                      styles.kindChipText,
                      active && styles.kindChipTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Title */}
          <Text style={styles.fieldLabel}>TITLE</Text>
          <View style={styles.inputBox}>
            <TextInput
              style={styles.textInput}
              value={title}
              onChangeText={setTitle}
              maxLength={60}
              placeholder={(BOOKING_PLACEHOLDERS[kind] || BOOKING_PLACEHOLDERS.OTHER).title}
              placeholderTextColor={Colors.textSecondaryMuted}
              accessibilityLabel="Booking title"
            />
          </View>

          {/* Details */}
          <Text style={styles.fieldLabel}>DETAILS (OPTIONAL)</Text>
          <View style={styles.inputBox}>
            <TextInput
              style={styles.textInput}
              value={details}
              onChangeText={setDetails}
              maxLength={120}
              placeholder={(BOOKING_PLACEHOLDERS[kind] || BOOKING_PLACEHOLDERS.OTHER).details}
              placeholderTextColor={Colors.textSecondaryMuted}
              accessibilityLabel="Booking details"
            />
          </View>

          {/* Status */}
          <Text style={styles.fieldLabel}>STATUS</Text>
          <View style={styles.statusRow}>
            {(
              [
                { value: 'PENDING', label: 'Not booked' },
                { value: 'DONE', label: 'Booked' },
                { value: 'NOT_NEEDED', label: 'Not needed' },
              ] as Array<{ value: BookingStatus; label: string }>
            ).map((opt) => {
              const active = status === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.statusChip, active && styles.statusChipActive]}
                  onPress={() => setStatus(opt.value)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.statusChipText,
                      active && styles.statusChipTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Reminder */}
          <Text style={styles.fieldLabel}>REMINDER DATES (OPTIONAL · PICK ONE OR MORE)</Text>
          <View style={styles.chipWrap}>
            {quickReminders.map((q) => {
              const active = q.value ? remindOns.includes(q.value) : remindOns.length === 0;
              return (
                <TouchableOpacity
                  key={q.label}
                  style={[styles.kindChip, active && styles.kindChipActive]}
                  onPress={() => (q.value ? toggleDay(q.value) : setRemindOns([]))}
                  activeOpacity={0.75}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: active }}
                >
                  <Text
                    style={[
                      styles.kindChipText,
                      active && styles.kindChipTextActive,
                    ]}
                  >
                    {q.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={styles.datePickerBtn}
            onPress={() => setShowDatePicker(true)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Choose reminder dates"
          >
            <View style={styles.datePickerIcon}>
              <Feather name="calendar" size={18} color={Colors.primary} />
            </View>
            <View style={styles.datePickerTextWrap}>
              <Text style={styles.datePickerTitle}>
                {remindOns.length ? 'Change reminder dates' : 'Pick dates on calendar'}
              </Text>
              <Text style={styles.datePickerSub}>
                {`Choose one or more days · up to ${MAX_BOOKING_REMINDERS}`}
              </Text>
            </View>
            <Feather name="chevron-right" size={18} color={Colors.textSecondaryMuted} />
          </TouchableOpacity>
          {remindOns.length > 0 && (
            <>
              <View style={styles.chipWrap}>
                {remindOns.map((day) => (
                  <TouchableOpacity
                    key={day}
                    style={[styles.kindChip, styles.kindChipActive, styles.dayChip]}
                    onPress={() => toggleDay(day)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove reminder ${formatShortDateLabel(day)}`}
                  >
                    <Text style={[styles.kindChipText, styles.kindChipTextActive]}>
                      {formatShortDateLabel(day)}
                    </Text>
                    <Feather name="x" size={13} color={Colors.white} />
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.helperText}>
                {remindOns.length === 1
                  ? `Reminder set for ${formatShortDateLabel(remindOns[0])}`
                  : `${remindOns.length} reminders set`}
              </Text>
            </>
          )}

          {/* Photos */}
          <Text style={styles.fieldLabel}>
            {`PHOTOS (OPTIONAL · UP TO ${MAX_BOOKING_FILES})`}
          </Text>
          <View style={styles.photoGrid}>
            {keptFiles.map((file, index) => (
              <View key={file.id} style={styles.photoTile}>
                {file.fileUrl && isImageFile(file) ? (
                  <Image source={{ uri: file.fileUrl }} style={styles.photoImage} resizeMode="cover" />
                ) : (
                  <View style={styles.photoDoc}>
                    <Ionicons name="document-text-outline" size={26} color={Colors.textLightMutedAlt} />
                  </View>
                )}
                <TouchableOpacity
                  style={styles.photoRemove}
                  onPress={() => setRemovedFileIds((prev) => [...prev, file.id])}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove attached photo ${index + 1}`}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Feather name="x" size={12} color={Colors.white} />
                </TouchableOpacity>
              </View>
            ))}
            {newFiles.map((file, index) => (
              <View key={`${file.uri}-${index}`} style={styles.photoTile}>
                <Image source={{ uri: file.uri }} style={styles.photoImage} resizeMode="cover" />
                <TouchableOpacity
                  style={styles.photoRemove}
                  onPress={() => setNewFiles((prev) => prev.filter((_, i) => i !== index))}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove new photo ${index + 1}`}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Feather name="x" size={12} color={Colors.white} />
                </TouchableOpacity>
              </View>
            ))}
            {canAddFile ? (
              <TouchableOpacity
                style={styles.photoAdd}
                onPress={() => setShowPhotoPicker(true)}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Add booking photo"
              >
                <Feather name="plus" size={20} color={Colors.primary} />
                <Text style={styles.photoAddText}>Add photo</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={styles.helperText}>{`${totalFiles} / ${MAX_BOOKING_FILES} added`}</Text>
        </ScrollView>

        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleSubmit}
            disabled={saving}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Save booking"
          >
            {saving ? (
              <ThreeDotsLoader color={Colors.white} size={6} middleSize={9} spacing={4} />
            ) : (
              <Text style={styles.saveBtnText}>
                {initialValues?.id ? 'Save changes' : 'Add booking'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        <TripDialog
          dialog={dialog}
          onClose={() => setDialog(INITIAL_TRIP_DIALOG_STATE)}
        />

        <AppCalendarDatePickerModal
          visible={showDatePicker}
          multiple
          title="Reminder dates"
          confirmText="Save dates"
          initialDates={remindOns}
          maxSelections={MAX_BOOKING_REMINDERS}
          minimumDate={pickerMin}
          maximumDate={pickerMax}
          onConfirmMultiple={(days) => setRemindOns(sortedDays(days))}
          onClose={() => setShowDatePicker(false)}
        />

        <AppImagePickerBottomSheet
          visible={showPhotoPicker}
          title="Add a photo"
          subtitle="Ticket, booking confirmation or receipt"
          onSelectImage={handlePickPhoto}
          onClose={() => setShowPhotoPicker(false)}
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(240, 145, 58, 0.35)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  datePickerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(240, 145, 58, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  datePickerTextWrap: { flex: 1 },
  datePickerTitle: { color: Colors.white, fontSize: 15, fontFamily: Fonts.semiBold },
  datePickerSub: {
    color: Colors.textSecondaryMuted,
    fontSize: 12,
    fontFamily: Fonts.medium,
    marginTop: 2,
  },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  photoTile: {
    width: 84,
    height: 84,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: 'rgba(143, 160, 181, 0.18)',
  },
  photoImage: { width: '100%', height: '100%' },
  photoDoc: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  photoRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoAdd: {
    width: 84,
    height: 84,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(143, 160, 181, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  photoAddText: { color: Colors.primary, fontSize: 12, fontFamily: Fonts.medium },
  dayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: Typography.size.titleSmall,
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
  headerPlaceholder: {
    width: 44,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
  },
  fieldLabel: {
    fontSize: Typography.size.captionSmall,
    fontFamily: Fonts.bold,
    color: Colors.textSecondaryMuted,
    letterSpacing: 1.1,
    marginTop: 18,
    marginBottom: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  kindChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: Colors.transparent,
  },
  kindChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  kindChipText: {
    fontSize: Typography.size.bodySmall,
    fontFamily: Fonts.semiBold,
    color: Colors.textLightMutedAlt,
  },
  kindChipTextActive: {
    color: Colors.background,
    fontFamily: Fonts.bold,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.borderBold,
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    height: 52,
    paddingHorizontal: 16,
  },
  textInput: {
    flex: 1,
    fontSize: Typography.size.bodyMedium,
    fontFamily: Fonts.medium,
    color: Colors.white,
    paddingVertical: 0,
  },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusChip: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: Colors.borderMutedAlt,
    borderRadius: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statusChipActive: {
    borderColor: Colors.accentTealMint,
    backgroundColor: 'rgba(45, 212, 191, 0.14)',
  },
  statusChipText: {
    fontSize: Typography.size.bodySmall,
    fontFamily: Fonts.semiBold,
    color: Colors.textLightMutedAlt,
  },
  statusChipTextActive: {
    color: Colors.accentTealMint,
    fontFamily: Fonts.bold,
  },
  helperText: {
    fontSize: Typography.size.caption,
    fontFamily: Fonts.medium,
    color: Colors.accentTealMint,
    marginTop: 8,
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: Typography.size.subtitle,
    fontFamily: Fonts.bold,
    color: Colors.white,
  },
});

export default AddTripBookingModal;
