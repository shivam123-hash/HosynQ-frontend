import { isAdultBirthDate } from '../../../utils/validation';
import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  TextInput,
  StatusBar,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { useAppDispatch, useAppSelector } from '../../../redux/store';
import {
  addManagedMemberThunk,
  updateChildAvatarThunk,
} from '../../../redux/features/family/familySlice';
import {
  AppCalendarDatePickerModal,
  parseDateTimeString,
  ThreeDotsLoader,
} from '../../../components';
import {
  ChooseAvatarBottomSheet,
  AvatarSelection,
} from '../../BasicProfileScreens/components';
import { Fonts } from '../../../units';

export type ChildRelationship = 'Daughter' | 'Son' | 'Grandchild' | 'Other';

export interface AddedChild {
  id: string;
  fullName: string;
}

export interface AddChildModalProps {
  visible: boolean;
  onClose: () => void;
  /** Called once the child exists and the photo step is done or skipped. */
  onChildAdded?: (child: AddedChild) => void;
  isScreen?: boolean;
}

/** "14 Mar 2022" -> "2022-03-14"; null when no valid date was picked. */
function toIsoDate(dateStr: string): string | null {
  if (!dateStr) return null;
  const parsed = parseDateTimeString(dateStr, 'date');
  if (!parsed || isNaN(parsed.getTime())) return null;
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function calculateAgeText(childName: string, dateStr: string): string {
  const displayName = childName.trim() || 'Child';
  if (!dateStr) return '';

  const date = parseDateTimeString(dateStr, 'date');
  if (!date || isNaN(date.getTime())) return '';

  const now = new Date();
  let years = now.getFullYear() - date.getFullYear();
  const m = now.getMonth() - date.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < date.getDate())) {
    years--;
  }

  if (years < 0) {
    return '';
  }

  if (years === 0) {
    let months =
      (now.getFullYear() - date.getFullYear()) * 12 +
      (now.getMonth() - date.getMonth());
    if (now.getDate() < date.getDate()) {
      months--;
    }
    if (months <= 0) {
      return `${displayName} was born recently.`;
    }
    return `${displayName} is ${months} ${months === 1 ? 'month' : 'months'} old.`;
  }

  return `${displayName} is ${years} ${years === 1 ? 'year' : 'years'} old.`;
}

export const AddChildModal: React.FC<AddChildModalProps> = ({
  visible,
  onClose,
  onChildAdded,
  isScreen = false,
}) => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { actionLoading } = useAppSelector((state) => state.family);

  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [relationship, setRelationship] =
    useState<ChildRelationship>('Daughter');
  const [formError, setFormError] = useState<string | null>(null);

  const [isNameFocused, setIsNameFocused] = useState(false);
  const [isDatePickerVisible, setIsDatePickerVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Set once the child is created: the screen stays and the photo sheet opens.
  const [createdChild, setCreatedChild] = useState<AddedChild | null>(null);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);

  const ageText = calculateAgeText(name, dob);
  const dobDate = dob ? parseDateTimeString(dob, 'date') : null;
  const isAdult = Boolean(dobDate && !isNaN(dobDate.getTime()) && isAdultBirthDate(dobDate));

  const resetForm = () => {
    setName('');
    setDob('');
    setRelationship('Daughter');
    setFormError(null);
    setCreatedChild(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  /** Leaves the screen after the photo step (saved or skipped). */
  const finish = () => {
    const child = createdChild;
    resetForm();
    if (child) onChildAdded?.(child);
    onClose();
  };

  const handleAddChild = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Please enter the child’s name.');
      return;
    }
    const birthDate = toIsoDate(dob);
    if (!birthDate) {
      setFormError('Please select the date of birth.');
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      // POST /family/members — same body as the first-time "add child" flow.
      const response = await dispatch(
        addManagedMemberThunk({
          role: 'DEPENDENT_CHILD_PROFILE',
          personal: {
            fullName: trimmedName,
            birthDate,
            familyRole: relationship,
          },
        })
      ).unwrap();

      const memberId =
        response?.member?.id || (response?.member as any)?.memberId;
      if (memberId) {
        setCreatedChild({
          id: memberId,
          fullName: response?.member?.fullName || trimmedName,
        });
      } else {
        // No id back means the photo can't be linked; the child still exists.
        Alert.alert('Child added', `${trimmedName} has been added to your family.`);
        handleClose();
      }
    } catch (err: any) {
      setFormError(
        typeof err === 'string' ? err : 'Could not add the child. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Same upload as the basic-profile avatar, with the new child's memberId.
  const handleSaveChildAvatar = async (avatar: AvatarSelection) => {
    if (!createdChild) return;
    setIsSavingAvatar(true);
    try {
      await dispatch(
        updateChildAvatarThunk(
          avatar.type === 'image'
            ? {
                memberId: createdChild.id,
                file: {
                  uri: avatar.uri,
                  type: avatar.mime || 'image/jpeg',
                  name: avatar.fileName || 'avatar.jpg',
                },
              }
            : { memberId: createdChild.id, avatarColor: avatar.colorKey }
        )
      ).unwrap();
      finish();
    } catch (err: any) {
      Alert.alert(
        'Photo not saved',
        typeof err === 'string' ? err : 'Could not save the photo. Please try again.'
      );
    } finally {
      setIsSavingAvatar(false);
    }
  };

  const isBusy = isSubmitting || actionLoading || Boolean(createdChild);

  const topPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? (StatusBar.currentHeight || 24) : 48
    ) + (Platform.OS === 'ios' ? 8 : 4);

  const mainContent = (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <StatusBar barStyle="light-content" />

      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerButtonLeft}
          onPress={createdChild ? finish : handleClose}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <Feather name="x" size={22} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Add a child</Text>
      </View>

      {/* Scrollable Form Content */}
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Input 1: Name */}
        <Text style={styles.inputLabel}>Name</Text>
        <View
          style={[
            styles.inputWrapper,
            isNameFocused && styles.inputWrapperFocused,
          ]}
        >
          <TextInput
            style={styles.textInput}
            value={name}
            onChangeText={(t) => {
              setName(t);
              setFormError(null);
            }}
            placeholder="Child's full name"
            placeholderTextColor="#6E8096"
            selectionColor="#F0913A"
            cursorColor="#F0913A"
            onFocus={() => setIsNameFocused(true)}
            onBlur={() => setIsNameFocused(false)}
            accessibilityLabel="Name"
          />
        </View>

        {/* Input 2: Date of birth */}
        <Text style={styles.inputLabel}>Date of birth</Text>
        <TouchableOpacity
          style={[
            styles.inputWrapper,
            isDatePickerVisible && styles.inputWrapperFocused,
          ]}
          onPress={() => setIsDatePickerVisible(true)}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Date of birth"
        >
          <Text
            style={[
              styles.textInputDisplay,
              !dob && styles.placeholderText,
            ]}
          >
            {dob || 'Select date of birth'}
          </Text>
          <Feather
            name="calendar"
            size={18}
            color={isDatePickerVisible ? '#F0913A' : '#8997AB'}
          />
        </TouchableOpacity>

        {/* Age Helper Text */}
        {ageText ? <Text style={styles.ageHelperText}>{ageText}</Text> : null}
        {isAdult ? (
          <Text style={styles.adultHintText}>It’s an adult · 18 years or older</Text>
        ) : null}

        {/* RELATIONSHIP Section */}
        <Text style={styles.roleSectionLabel}>RELATIONSHIP</Text>
        <View style={styles.roleChipsRow}>
          {(['Daughter', 'Son', 'Grandchild', 'Other'] as ChildRelationship[]).map(
            (rel) => {
              const isSelected = relationship === rel;
              return (
                <TouchableOpacity
                  key={rel}
                  style={[
                    styles.roleChip,
                    isSelected ? styles.roleChipActive : styles.roleChipInactive,
                  ]}
                  onPress={() => setRelationship(rel)}
                  activeOpacity={0.75}
                  accessibilityRole="button"
                  accessibilityLabel={`Relationship ${rel}`}
                >
                  <Text
                    style={[
                      styles.roleChipText,
                      isSelected
                        ? styles.roleChipTextActive
                        : styles.roleChipTextInactive,
                    ]}
                  >
                    {rel}
                  </Text>
                </TouchableOpacity>
              );
            }
          )}
        </View>

        {/* Info Notice Box */}
        <View style={styles.infoNoticeBox}>
          <Feather
            name="shield"
            size={18}
            color="#8997AB"
            style={styles.infoNoticeIcon}
          />
          <Text style={styles.infoNoticeText}>
            Children don't need a phone. Parents manage their profile, location
            and reminders.
          </Text>
        </View>

      </ScrollView>

      {/* Pinned Bottom Button */}
      <View
        style={[
          styles.pinnedBottomContainer,
          { paddingBottom: Math.max(insets.bottom, 16) + 4 },
        ]}
      >
        {formError ? (
          <Text style={styles.formErrorText}>{formError}</Text>
        ) : null}
        <TouchableOpacity
          style={[styles.addChildButton, isBusy && styles.buttonDisabled]}
          onPress={handleAddChild}
          disabled={isBusy}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Add child"
        >
          {isSubmitting ? (
            <ThreeDotsLoader color="#0B1A2F" size={6} middleSize={9} spacing={4} />
          ) : (
            <Text style={styles.addChildButtonText}>Add child</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Custom Calendar DOB Picker Modal */}
      <AppCalendarDatePickerModal
        visible={isDatePickerVisible}
        title="Date of birth"
        initialDate={dob}
        maximumDate={new Date()}
        onConfirm={(selectedDate, formattedDate) => {
          setDob(formattedDate);
          setFormError(null);
          setIsDatePickerVisible(false);
        }}
        onClose={() => setIsDatePickerVisible(false)}
      />

      {/* After the child is created: add their photo or pick a colour */}
      <ChooseAvatarBottomSheet
        visible={Boolean(createdChild)}
        fullName={createdChild?.fullName}
        subtitle={`${createdChild?.fullName || 'Your child'} is added. Add a photo, or keep their initial on a colour.`}
        photoCaption="Photo"
        initialCaption="Initial"
        loading={isSavingAvatar}
        onClose={finish}
        onSaveAvatar={handleSaveChildAvatar}
      />
    </View>
  );

  if (isScreen) {
    return mainContent;
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={createdChild ? finish : handleClose}
    >
      {mainContent}
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1A2F',
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    position: 'relative',
  },
  headerButtonLeft: {
    position: 'absolute',
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#3A4556',
    backgroundColor: '#122440',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  inputLabel: {
    fontSize: 14,
    color: '#CAD4DF',
    fontFamily: Fonts.medium,
    marginTop: 18,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#11223A',
    borderRadius: 16,
    borderWidth: 1.2,
    borderColor: '#1F3352',
    height: 52,
    paddingHorizontal: 16,
  },
  inputWrapperFocused: {
    borderColor: '#F0913A',
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: '#FFFFFF',
    fontFamily: Fonts.medium,
    padding: 0,
  },
  textInputDisplay: {
    flex: 1,
    fontSize: 15,
    color: '#FFFFFF',
    fontFamily: Fonts.medium,
  },
  placeholderText: {
    color: '#6F8099',
  },
  adultHintText: {
    fontSize: 12.5,
    color: '#F0913A',
    marginTop: 4,
    paddingHorizontal: 4,
  },
  ageHelperText: {
    fontSize: 12.5,
    color: '#CAD4DF',
    marginTop: 6,
    paddingHorizontal: 4,
  },
  roleSectionLabel: {
    fontSize: 12,
    color: '#8997AB',
    fontFamily: Fonts.bold,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 10,
  },
  roleChipsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  roleChip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 18,
    borderWidth: 1.2,
  },
  roleChipActive: {
    backgroundColor: 'rgba(240, 145, 58, 0.12)',
    borderColor: '#F0913A',
  },
  roleChipInactive: {
    backgroundColor: '#14253E',
    borderColor: '#233754',
  },
  roleChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  roleChipTextActive: {
    color: '#0B1A2F',
    fontFamily: Fonts.bold,
  },
  roleChipTextInactive: {
    color: '#C8D1DC',
    fontFamily: Fonts.medium,
  },
  infoNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#11223A',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 14,
    marginTop: 20,
    gap: 12,
  },
  infoNoticeIcon: {
    flexShrink: 0,
  },
  infoNoticeText: {
    flex: 1,
    fontSize: 12.5,
    color: '#8A9BAE',
    lineHeight: 18,
  },
  pinnedBottomContainer: {
    borderTopWidth: 1,
    borderTopColor: '#1D314E',
    backgroundColor: '#0B1A2F',
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  addChildButton: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F0913A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formErrorText: {
    color: '#F87171',
    fontSize: 13,
    fontFamily: Fonts.regular,
    textAlign: 'center',
    marginBottom: 10,
  },
  addChildButtonText: {
    fontSize: 16,
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});

export default AddChildModal;