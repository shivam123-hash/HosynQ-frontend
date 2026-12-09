import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Pressable,
  Keyboard,
  findNodeHandle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../../units/Colors';
import CommonBtn from '../../../components/CommonBtn';
import {
  AppDateTimePicker,
  AppImagePickerBottomSheet,
  SelectedImage,
  formatDate,
  parseDateTimeString,
} from '../../../components';
import { PersonalInfoHeader } from '../components';

const SPECIALITY_OPTIONS = [
  'General physician',
  'Pediatrician',
  'Gynaecologist',
  'Cardiologist',
  'Other',
];

const REPEAT_FREQUENCY_OPTIONS = [
  '3 months',
  '6 months',
  '1 year',
  '2 years',
  'Once',
  'Custom',
];

const CUSTOM_REPEAT = 'Custom';

import VisibilityDropdown, { type Visibility } from '../../../components/VisibilityDropdown';

export interface HealthDoctorData {
  doctorName: string;
  speciality: string;
  phoneCode: string;
  phoneNumber: string;
  clinicName: string;
  clinicLocation: string;
}

export interface HealthHospitalData {
  preferredHospital: string;
}

export interface HealthItemChip {
  id: string;
  label: string;
}

export interface HealthCheckupData {
  lastCheckup: string;
  nextCheckup: string;
  repeatEvery: string;
  /** Days between checkups, only used when repeatEvery is 'Custom'. */
  customDays?: string;
}

export interface HealthEyesightData {
  wears: 'Glasses' | 'Contacts' | 'Neither';
  rightEyePower: string;
  leftEyePower: string;
  lastEyeTest: string;
  attachedReport?: string | null;
}

export interface HealthProfileFormValues {
  /** Who in the family can see the health section. Left out, the saved setting stays. */
  visibility?: Visibility;
  doctor: HealthDoctorData;
  hospital: HealthHospitalData;
  allergies: HealthItemChip[];
  conditions: HealthItemChip[];
  medications: HealthItemChip[];
  checkups: HealthCheckupData;
  eyesight: HealthEyesightData;
}

export const DEFAULT_HEALTH_FORM_VALUES: HealthProfileFormValues = {
  doctor: {
    doctorName: '',
    speciality: '',
    phoneCode: '+91',
    phoneNumber: '',
    clinicName: '',
    clinicLocation: '',
  },
  hospital: {
    preferredHospital: '',
  },
  allergies: [],
  conditions: [],
  medications: [],
  checkups: {
    lastCheckup: '',
    nextCheckup: '',
    repeatEvery: '1 year',
    customDays: '',
  },
  eyesight: {
    wears: 'Neither',
    rightEyePower: '',
    leftEyePower: '',
    lastEyeTest: '',
    attachedReport: null,
  },
};

export interface HealthProfileInputScreenProps {
  initialValues?: Partial<HealthProfileFormValues>;
  userName?: string;
  onClose?: () => void;
  onSave?: (values: HealthProfileFormValues) => void;
  onSelectClinicLocation?: () => void;
  onSelectHospital?: () => void;
}

const HealthProfileInputScreen: React.FC<HealthProfileInputScreenProps> = ({
  initialValues,
  userName = 'Priya',
  onClose,
  onSave,
  onSelectClinicLocation,
  onSelectHospital,
}) => {
  const insets = useSafeAreaInsets();

  const [form, setForm] = useState<HealthProfileFormValues>({
    ...DEFAULT_HEALTH_FORM_VALUES,
    ...(initialValues || {}),
    doctor: {
      ...DEFAULT_HEALTH_FORM_VALUES.doctor,
      ...(initialValues?.doctor || {}),
    },
    hospital: {
      ...DEFAULT_HEALTH_FORM_VALUES.hospital,
      ...(initialValues?.hospital || {}),
    },
    checkups: {
      ...DEFAULT_HEALTH_FORM_VALUES.checkups,
      ...(initialValues?.checkups || {}),
    },
    eyesight: {
      ...DEFAULT_HEALTH_FORM_VALUES.eyesight,
      ...(initialValues?.eyesight || {}),
    },
    allergies: initialValues?.allergies || DEFAULT_HEALTH_FORM_VALUES.allergies,
    conditions:
      initialValues?.conditions || DEFAULT_HEALTH_FORM_VALUES.conditions,
    medications:
      initialValues?.medications || DEFAULT_HEALTH_FORM_VALUES.medications,
  });

  const [pickerConfig, setPickerConfig] = useState<{
    visible: boolean;
    target: 'lastCheckup' | 'nextCheckup' | 'lastEyeTest' | null;
    title: string;
    format: 'DD MMM YYYY' | 'MMM YYYY';
  }>({
    visible: false,
    target: null,
    title: '',
    format: 'DD MMM YYYY',
  });

  const [dropdownConfig, setDropdownConfig] = useState<{
    visible: boolean;
    target: 'speciality' | 'repeatEvery' | null;
    title: string;
    subtitle: string;
    options: string[];
  }>({
    visible: false,
    target: null,
    title: '',
    subtitle: '',
    options: [],
  });

  const [showReportPicker, setShowReportPicker] = useState(false);
  const hasEditedRef = useRef(false);

  const updateForm = (
    updater: (prev: HealthProfileFormValues) => HealthProfileFormValues,
  ) => {
    hasEditedRef.current = true;
    setForm(updater);
  };

  useEffect(() => {
    if (!initialValues || hasEditedRef.current) return;
    setForm({
      ...DEFAULT_HEALTH_FORM_VALUES,
      ...initialValues,
      doctor: {
        ...DEFAULT_HEALTH_FORM_VALUES.doctor,
        ...(initialValues.doctor || {}),
      },
      hospital: {
        ...DEFAULT_HEALTH_FORM_VALUES.hospital,
        ...(initialValues.hospital || {}),
      },
      checkups: {
        ...DEFAULT_HEALTH_FORM_VALUES.checkups,
        ...(initialValues.checkups || {}),
      },
      eyesight: {
        ...DEFAULT_HEALTH_FORM_VALUES.eyesight,
        ...(initialValues.eyesight || {}),
      },
      allergies:
        initialValues.allergies || DEFAULT_HEALTH_FORM_VALUES.allergies,
      conditions:
        initialValues.conditions || DEFAULT_HEALTH_FORM_VALUES.conditions,
      medications:
        initialValues.medications || DEFAULT_HEALTH_FORM_VALUES.medications,
    });
  }, [initialValues]);

  // Adding chip state
  const [newAllergyText, setNewAllergyText] = useState('');
  const [isAddingAllergy, setIsAddingAllergy] = useState(false);

  const [newConditionText, setNewConditionText] = useState('');
  const [isAddingCondition, setIsAddingCondition] = useState(false);

  const [newMedicationText, setNewMedicationText] = useState('');
  const [isAddingMedication, setIsAddingMedication] = useState(false);

  // Keyboard and focus tracking
  const scrollViewRef = useRef<any>(null);
  const customDaysInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [customDaysError, setCustomDaysError] = useState(false);
  const isCustomRepeat = form.checkups.repeatEvery === CUSTOM_REPEAT;
  const customDaysNumber = Number(form.checkups.customDays || '');
  const hasValidCustomDays =
    Number.isInteger(customDaysNumber) && customDaysNumber > 0;
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates ? e.endCoordinates.height : 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleInputFocus = (event: any) => {
    if (scrollViewRef.current) {
      const nodeHandle = findNodeHandle(event.target);
      if (nodeHandle) {
        setTimeout(() => {
          (scrollViewRef.current as any)
            ?.getScrollResponder?.()
            ?.scrollResponderScrollNativeHandleToKeyboard(nodeHandle, 120, true);
        }, 120);
      }
    }
  };

  const handleOpenAddAllergy = () => {
    // Only opens the field; its autoFocus scrolls it above the keyboard once.
    setIsAddingAllergy(true);
  };

  const handleOpenAddCondition = () => {
    // Only opens the field; its autoFocus scrolls it above the keyboard once.
    setIsAddingCondition(true);
  };

  const handleOpenAddMedication = () => {
    // Only opens the field; its autoFocus scrolls it above the keyboard once.
    setIsAddingMedication(true);
  };

  const handleRemoveAllergy = (id: string) => {
    setForm((prev) => ({
      ...prev,
      allergies: prev.allergies.filter((a) => a.id !== id),
    }));
  };

  const handleAddAllergy = () => {
    if (!newAllergyText.trim()) {
      setIsAddingAllergy(false);
      return;
    }
    const newChip: HealthItemChip = {
      id: Date.now().toString(),
      label: newAllergyText.trim(),
    };
    setForm((prev) => ({
      ...prev,
      allergies: [...prev.allergies, newChip],
    }));
    // The field stays open and focused, so the keyboard does not drop and
    // the screen does not jump; tap outside (or leave it empty) to close.
    setNewAllergyText('');
  };

  const handleAllergyBlur = () => {
    if (newAllergyText.trim()) handleAddAllergy();
    setIsAddingAllergy(false);
  };

  const handleRemoveCondition = (id: string) => {
    setForm((prev) => ({
      ...prev,
      conditions: prev.conditions.filter((c) => c.id !== id),
    }));
  };

  const handleAddCondition = () => {
    if (!newConditionText.trim()) {
      setIsAddingCondition(false);
      return;
    }
    const newChip: HealthItemChip = {
      id: Date.now().toString(),
      label: newConditionText.trim(),
    };
    setForm((prev) => ({
      ...prev,
      conditions: [...prev.conditions, newChip],
    }));
    // The field stays open and focused, so the keyboard does not drop and
    // the screen does not jump; tap outside (or leave it empty) to close.
    setNewConditionText('');
  };

  const handleConditionBlur = () => {
    if (newConditionText.trim()) handleAddCondition();
    setIsAddingCondition(false);
  };

  const handleRemoveMedication = (id: string) => {
    setForm((prev) => ({
      ...prev,
      medications: prev.medications.filter((m) => m.id !== id),
    }));
  };

  const handleAddMedication = () => {
    if (!newMedicationText.trim()) {
      setIsAddingMedication(false);
      return;
    }
    const newChip: HealthItemChip = {
      id: Date.now().toString(),
      label: newMedicationText.trim(),
    };
    setForm((prev) => ({
      ...prev,
      medications: [...prev.medications, newChip],
    }));
    // The field stays open and focused, so the keyboard does not drop and
    // the screen does not jump; tap outside (or leave it empty) to close.
    setNewMedicationText('');
  };

  const handleMedicationBlur = () => {
    if (newMedicationText.trim()) handleAddMedication();
    setIsAddingMedication(false);
  };

  const handleSave = () => {
    if (isCustomRepeat && !hasValidCustomDays) {
      setCustomDaysError(true);
      customDaysInputRef.current?.focus();
      return;
    }
    const pending = (text: string, list: HealthItemChip[]) =>
      text.trim()
        ? [...list, { id: Date.now().toString(), label: text.trim() }]
        : list;
    onSave?.({
      ...form,
      allergies: pending(newAllergyText, form.allergies),
      conditions: pending(newConditionText, form.conditions),
      medications: pending(newMedicationText, form.medications),
    });
  };

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <PersonalInfoHeader
        title="Health profile"
        subtitle={`${userName} · Section 3 of 5 · Edit`}
        onBack={onClose}
        icon="close"
      />

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollViewRef}
          style={styles.scrollContainer}
          contentContainerStyle={[
            styles.scrollContent,
            // iOS already lifts the content with KeyboardAvoidingView; adding the
            // keyboard height again made the list jump (flicker) on every focus.
            Platform.OS === 'android' && keyboardHeight > 0
              ? { paddingBottom: keyboardHeight + 100 }
              : null,
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* SECTION 1: DOCTOR */}
          <Text style={styles.sectionHeader}>DOCTOR</Text>

          {/* Doctor's name */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Doctor's name</Text>
            <TextInput
              style={styles.textInput}
              value={form.doctor.doctorName}
              placeholder="Dr. Anjali Rao"
              placeholderTextColor="#60728B"
              onFocus={handleInputFocus}
              onChangeText={(text) =>
                updateForm((prev) => ({
                  ...prev,
                  doctor: { ...prev.doctor, doctorName: text },
                }))
              }
            />
          </View>

          {/* Speciality */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Speciality</Text>
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.pickerField}
              onPress={() =>
                setDropdownConfig({
                  visible: true,
                  target: 'speciality',
                  title: 'Speciality',
                  subtitle: 'Select doctor speciality',
                  options: SPECIALITY_OPTIONS,
                })
              }
            >
              <Text
                style={[
                  styles.pickerValueText,
                  !form.doctor.speciality && styles.pickerPlaceholderText,
                ]}
              >
                {form.doctor.speciality || 'Select speciality'}
              </Text>
              <Feather name="chevron-down" size={18} color="#8E9BAE" />
            </TouchableOpacity>
          </View>

          {/* Doctor's phone */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Doctor's phone</Text>
            <View style={styles.phoneInputContainer}>
              <View style={styles.phoneCodeBox}>
                <Text style={styles.phoneCodeText}>
                  {form.doctor.phoneCode}
                </Text>
              </View>
              <TextInput
                style={styles.phoneTextInput}
                value={form.doctor.phoneNumber}
                placeholder="98765 01234"
                placeholderTextColor="#60728B"
                keyboardType="phone-pad"
                onFocus={handleInputFocus}
                onChangeText={(text) =>
                  updateForm((prev) => ({
                    ...prev,
                    doctor: { ...prev.doctor, phoneNumber: text },
                  }))
                }
              />
            </View>
          </View>

          {/* Clinic name */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Clinic name</Text>
            <TextInput
              style={styles.textInput}
              value={form.doctor.clinicName}
              placeholder="Rao Clinic"
              placeholderTextColor="#60728B"
              onFocus={handleInputFocus}
              onChangeText={(text) =>
                updateForm((prev) => ({
                  ...prev,
                  doctor: { ...prev.doctor, clinicName: text },
                }))
              }
            />
          </View>

          {/* Clinic location */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Clinic location</Text>
            <View style={styles.iconInputContainer}>
              <Feather
                name="map-pin"
                size={16}
                color="#8E9BAE"
                style={styles.inputLeftIcon}
              />
              <TextInput
                style={styles.iconTextInput}
                value={form.doctor.clinicLocation}
                placeholder="e.g. Sector 47, Gurugram"
                placeholderTextColor="#60728B"
                onFocus={handleInputFocus}
                onChangeText={(text) =>
                  updateForm((prev) => ({
                    ...prev,
                    doctor: { ...prev.doctor, clinicLocation: text },
                  }))
                }
              />
            </View>
          </View>

          {/* SECTION 2: HOSPITAL */}
          <Text style={[styles.sectionHeader, styles.sectionHeaderSpaced]}>
            HOSPITAL
          </Text>

          {/* Preferred hospital */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Preferred hospital</Text>
            <View style={styles.iconInputContainer}>
              <Feather
                name="home"
                size={16}
                color="#8E9BAE"
                style={styles.inputLeftIcon}
              />
              <TextInput
                style={styles.iconTextInput}
                value={form.hospital.preferredHospital}
                placeholder="e.g. CityCare Hospital, Sector 38"
                placeholderTextColor="#60728B"
                onFocus={handleInputFocus}
                onChangeText={(text) =>
                  updateForm((prev) => ({
                    ...prev,
                    hospital: { ...prev.hospital, preferredHospital: text },
                  }))
                }
              />
            </View>
          </View>

          {/* SECTION 3: ALLERGIES AND CONDITIONS */}
          <Text style={[styles.sectionHeader, styles.sectionHeaderSpaced]}>
            ALLERGIES AND CONDITIONS
          </Text>

          {/* Allergies */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Allergies</Text>
            <View style={styles.chipsContainer}>
              <View style={styles.chipsRow}>
                {form.allergies.map((allergy) => (
                  <View key={allergy.id} style={styles.chip}>
                    <Text style={styles.chipText}>{allergy.label}</Text>
                    <TouchableOpacity
                      onPress={() => handleRemoveAllergy(allergy.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={styles.chipCloseBtn}
                    >
                      <Text style={styles.chipCloseText}>×</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              {isAddingAllergy ? (
                <View style={styles.inlineAddContainer}>
                  <TextInput
                    style={styles.inlineAddInput}
                    value={newAllergyText}
                    placeholder="e.g. Peanuts · Severe"
                    placeholderTextColor="#60728B"
                    autoFocus
                    onChangeText={setNewAllergyText}
                    onFocus={handleInputFocus}
                    onSubmitEditing={handleAddAllergy}
                    onBlur={handleAllergyBlur}
                    blurOnSubmit={false}
                    returnKeyType="done"
                  />
                  <TouchableOpacity
                    onPress={handleAddAllergy}
                    style={styles.inlineAddDoneBtn}
                  >
                    <Text style={styles.inlineAddDoneText}>Add</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={styles.addChipBtn}
                  onPress={handleOpenAddAllergy}
                >
                  <Text style={styles.addChipBtnText}>Add allergy</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Conditions */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Conditions</Text>
            <View style={styles.chipsContainer}>
              <View style={styles.chipsRow}>
                {form.conditions.map((condition) => (
                  <View key={condition.id} style={styles.chip}>
                    <Text style={styles.chipText}>{condition.label}</Text>
                    <TouchableOpacity
                      onPress={() => handleRemoveCondition(condition.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={styles.chipCloseBtn}
                    >
                      <Text style={styles.chipCloseText}>×</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              {isAddingCondition ? (
                <View style={styles.inlineAddContainer}>
                  <TextInput
                    style={styles.inlineAddInput}
                    value={newConditionText}
                    placeholder="e.g. Asthma · since 2018"
                    placeholderTextColor="#60728B"
                    autoFocus
                    onChangeText={setNewConditionText}
                    onFocus={handleInputFocus}
                    onSubmitEditing={handleAddCondition}
                    onBlur={handleConditionBlur}
                    blurOnSubmit={false}
                    returnKeyType="done"
                  />
                  <TouchableOpacity
                    onPress={handleAddCondition}
                    style={styles.inlineAddDoneBtn}
                  >
                    <Text style={styles.inlineAddDoneText}>Add</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={styles.addChipBtn}
                  onPress={handleOpenAddCondition}
                >
                  <Text style={styles.addChipBtnText}>Add condition</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* SECTION 4: MEDICATIONS */}
          <Text style={[styles.sectionHeader, styles.sectionHeaderSpaced]}>
            MEDICATIONS
          </Text>

          {/* Regular medicines */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Regular medicines</Text>
            <View style={styles.chipsContainer}>
              <View style={styles.chipsRow}>
                {form.medications.map((med) => (
                  <View key={med.id} style={styles.chip}>
                    <Text style={styles.chipText}>{med.label}</Text>
                    <TouchableOpacity
                      onPress={() => handleRemoveMedication(med.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={styles.chipCloseBtn}
                    >
                      <Text style={styles.chipCloseText}>×</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              {isAddingMedication ? (
                <View style={styles.inlineAddContainer}>
                  <TextInput
                    style={styles.inlineAddInput}
                    value={newMedicationText}
                    placeholder="e.g. Omega 3 · daily"
                    placeholderTextColor="#60728B"
                    autoFocus
                    onChangeText={setNewMedicationText}
                    onFocus={handleInputFocus}
                    onSubmitEditing={handleAddMedication}
                    onBlur={handleMedicationBlur}
                    blurOnSubmit={false}
                    returnKeyType="done"
                  />
                  <TouchableOpacity
                    onPress={handleAddMedication}
                    style={styles.inlineAddDoneBtn}
                  >
                    <Text style={styles.inlineAddDoneText}>Add</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={styles.addChipBtn}
                  onPress={handleOpenAddMedication}
                >
                  <Text style={styles.addChipBtnText}>Add medicine</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* SECTION 5: CHECKUPS */}
          <Text style={[styles.sectionHeader, styles.sectionHeaderSpaced]}>
            CHECKUPS
          </Text>

          <View style={styles.sideBySideRow}>
            {/* Last checkup */}
            <View style={styles.sideCol}>
              <Text style={styles.fieldLabel}>Last checkup</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.datePickerCard}
                onPress={() =>
                  setPickerConfig({
                    visible: true,
                    target: 'lastCheckup',
                    title: 'Last Checkup',
                    format: 'DD MMM YYYY',
                  })
                }
              >
                <Text style={styles.datePickerValueText}>
                  {form.checkups.lastCheckup}
                </Text>
                <Feather name="calendar" size={17} color="#8E9BAE" />
              </TouchableOpacity>
            </View>

            {/* Next checkup */}
            <View style={styles.sideCol}>
              <Text style={styles.fieldLabel}>Next checkup</Text>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.datePickerCard}
                onPress={() =>
                  setPickerConfig({
                    visible: true,
                    target: 'nextCheckup',
                    title: 'Next Checkup',
                    format: 'MMM YYYY',
                  })
                }
              >
                <Text style={styles.datePickerValueText}>
                  {form.checkups.nextCheckup}
                </Text>
                <Feather name="calendar" size={17} color="#8E9BAE" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Repeat every */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Repeat every</Text>
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.pickerField}
              onPress={() =>
                setDropdownConfig({
                  visible: true,
                  target: 'repeatEvery',
                  title: 'Repeat every',
                  subtitle: 'Select checkup frequency',
                  options: REPEAT_FREQUENCY_OPTIONS,
                })
              }
            >
              <Text
                style={[
                  styles.pickerValueText,
                  !form.checkups.repeatEvery && styles.pickerPlaceholderText,
                ]}
              >
                {form.checkups.repeatEvery || 'Select frequency'}
              </Text>
              <Feather name="chevron-down" size={18} color="#8E9BAE" />
            </TouchableOpacity>
          </View>

          {/* Custom repeat: number of days, only while "Custom" is selected */}
          {isCustomRepeat ? (
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Repeat after</Text>
              <View
                style={[
                  styles.iconInputContainer,
                  customDaysError && styles.inputErrorBorder,
                ]}
              >
                <TextInput
                  ref={customDaysInputRef}
                  testID="custom-repeat-days-input"
                  style={styles.iconTextInput}
                  value={form.checkups.customDays || ''}
                  placeholder="Enter number of days"
                  placeholderTextColor="#60728B"
                  keyboardType="number-pad"
                  maxLength={4}
                  returnKeyType="done"
                  onFocus={handleInputFocus}
                  onChangeText={(text) => {
                    const digits = text.replace(/[^0-9]/g, '');
                    if (customDaysError) setCustomDaysError(false);
                    updateForm((prev) => ({
                      ...prev,
                      checkups: { ...prev.checkups, customDays: digits },
                    }));
                  }}
                />
                <Text style={styles.inputSuffixText}>
                  {customDaysNumber === 1 ? 'day' : 'days'}
                </Text>
              </View>
              <Text
                style={[
                  styles.helperText,
                  customDaysError && styles.inputErrorText,
                ]}
              >
                {customDaysError
                  ? 'Enter how many days between checkups'
                  : hasValidCustomDays
                  ? `Checkup repeats every ${customDaysNumber} ${
                      customDaysNumber === 1 ? 'day' : 'days'
                    }`
                  : 'How many days after a checkup should the next one be?'}
              </Text>
            </View>
          ) : null}

          {/* SECTION 6: EYESIGHT */}
          <Text style={[styles.sectionHeader, styles.sectionHeaderSpaced]}>
            EYESIGHT
          </Text>

          {/* Wears (pick one) */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Wears (pick one)</Text>
            <View style={styles.wearsPillsRow}>
              {(['Glasses', 'Contacts', 'Neither'] as const).map((option) => {
                const isSelected = form.eyesight.wears === option;
                return (
                  <TouchableOpacity
                    key={option}
                    activeOpacity={0.7}
                    onPress={() =>
                      setForm((prev) => ({
                        ...prev,
                        eyesight: { ...prev.eyesight, wears: option },
                      }))
                    }
                    style={[
                      styles.wearsPill,
                      isSelected && styles.wearsPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.wearsPillText,
                        isSelected && styles.wearsPillTextActive,
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Right & Left eye power */}
          <View style={styles.sideBySideRow}>
            <View style={styles.sideCol}>
              <Text style={styles.fieldLabel}>Right eye power</Text>
              <TextInput
                style={styles.textInput}
                value={form.eyesight.rightEyePower}
                placeholder="-1.25"
                placeholderTextColor="#60728B"
                keyboardType="numbers-and-punctuation"
                onFocus={handleInputFocus}
                onChangeText={(text) =>
                  setForm((prev) => ({
                    ...prev,
                    eyesight: { ...prev.eyesight, rightEyePower: text },
                  }))
                }
              />
            </View>

            <View style={styles.sideCol}>
              <Text style={styles.fieldLabel}>Left eye power</Text>
              <TextInput
                style={styles.textInput}
                value={form.eyesight.leftEyePower}
                placeholder="-1.00"
                placeholderTextColor="#60728B"
                keyboardType="numbers-and-punctuation"
                onFocus={handleInputFocus}
                onChangeText={(text) =>
                  setForm((prev) => ({
                    ...prev,
                    eyesight: { ...prev.eyesight, leftEyePower: text },
                  }))
                }
              />
            </View>
          </View>

          {/* Last eye test */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Last eye test</Text>
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.datePickerCard}
              onPress={() =>
                setPickerConfig({
                  visible: true,
                  target: 'lastEyeTest',
                  title: 'Last Eye Test',
                  format: 'DD MMM YYYY',
                })
              }
            >
              <Text style={styles.datePickerValueText}>
                {form.eyesight.lastEyeTest}
              </Text>
              <Feather name="calendar" size={17} color="#8E9BAE" />
            </TouchableOpacity>
          </View>

          {/* Attach prescription or reports */}
          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.attachBtn}
            onPress={() => setShowReportPicker(true)}
          >
            <Feather name="paperclip" size={17} color="#F0913A" />
            <Text style={styles.attachBtnText} numberOfLines={1}>
              {form.eyesight.attachedReport
                ? `Attached: ${form.eyesight.attachedReport.split('/').pop()}`
                : 'Attach prescription or reports'}
            </Text>
          </TouchableOpacity>

          {/* Who in the family can see this section */}
          <View style={{ marginTop: 24 }}>
            <VisibilityDropdown
              value={form.visibility ?? 'ONLY_ME'}
              onChange={(v) => setForm((prev) => ({ ...prev, visibility: v }))}
              boxStyle={styles.pickerField}
              labelStyle={styles.fieldLabel}
            />
          </View>
        </ScrollView>

        {/* Bottom Save Button */}
        <View style={styles.bottomBar}>
          <CommonBtn
            title="Save"
            onPress={handleSave}
            backgroundColor={Colors.primary || '#F0913A'}
            textColor="#FFFFFF"
            height={52}
            borderRadius={26}
          />
        </View>
      </KeyboardAvoidingView>

      {/* Date Picker */}
      <AppDateTimePicker
        visible={pickerConfig.visible}
        mode="date"
        title={pickerConfig.title}
        date={parseDateTimeString(
          pickerConfig.target === 'lastCheckup'
            ? form.checkups.lastCheckup
            : pickerConfig.target === 'nextCheckup'
            ? form.checkups.nextCheckup
            : form.eyesight.lastEyeTest,
          'date',
        )}
        onConfirm={(selectedDate) => {
          if (pickerConfig.target === 'lastCheckup') {
            setForm((prev) => ({
              ...prev,
              checkups: {
                ...prev.checkups,
                lastCheckup: formatDate(selectedDate, pickerConfig.format),
              },
            }));
          } else if (pickerConfig.target === 'nextCheckup') {
            setForm((prev) => ({
              ...prev,
              checkups: {
                ...prev.checkups,
                nextCheckup: formatDate(selectedDate, pickerConfig.format),
              },
            }));
          } else if (pickerConfig.target === 'lastEyeTest') {
            setForm((prev) => ({
              ...prev,
              eyesight: {
                ...prev.eyesight,
                lastEyeTest: formatDate(selectedDate, pickerConfig.format),
              },
            }));
          }
          setPickerConfig((prev) => ({ ...prev, visible: false }));
        }}
        onCancel={() =>
          setPickerConfig((prev) => ({ ...prev, visible: false }))
        }
      />

      {/* Custom Dark Dropdown Modal (replaces native Alert dropdowns) */}
      <Modal
        animationType="fade"
        transparent
        visible={dropdownConfig.visible}
        onRequestClose={() =>
          setDropdownConfig((prev) => ({ ...prev, visible: false }))
        }
        statusBarTranslucent
      >
        <Pressable
          style={styles.dropdownOverlay}
          onPress={() =>
            setDropdownConfig((prev) => ({ ...prev, visible: false }))
          }
        >
          <Pressable
            style={styles.dropdownCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.dropdownHeader}>
              <View>
                <Text style={styles.dropdownTitle}>{dropdownConfig.title}</Text>
                {Boolean(dropdownConfig.subtitle) && (
                  <Text style={styles.dropdownSubtitle}>
                    {dropdownConfig.subtitle}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                onPress={() =>
                  setDropdownConfig((prev) => ({ ...prev, visible: false }))
                }
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Feather name="x" size={20} color="#8E9BAE" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.dropdownOptionsList}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {dropdownConfig.options.map((opt) => {
                const currentVal =
                  dropdownConfig.target === 'speciality'
                    ? form.doctor.speciality
                    : form.checkups.repeatEvery;
                const isSelected = currentVal === opt;
                return (
                  <TouchableOpacity
                    key={opt}
                    activeOpacity={0.7}
                    style={[
                      styles.dropdownOptionItem,
                      isSelected && styles.dropdownOptionItemSelected,
                    ]}
                    onPress={() => {
                      if (dropdownConfig.target === 'speciality') {
                        updateForm((prev) => ({
                          ...prev,
                          doctor: { ...prev.doctor, speciality: opt },
                        }));
                      } else if (dropdownConfig.target === 'repeatEvery') {
                        updateForm((prev) => ({
                          ...prev,
                          checkups: { ...prev.checkups, repeatEvery: opt },
                        }));
                        setCustomDaysError(false);
                        if (opt === CUSTOM_REPEAT && !hasValidCustomDays) {
                          // Let the picker close, then put the cursor in the days box.
                          setTimeout(() => customDaysInputRef.current?.focus(), 350);
                        }
                      }
                      setDropdownConfig((prev) => ({ ...prev, visible: false }));
                    }}
                  >
                    <Text
                      style={[
                        styles.dropdownOptionText,
                        isSelected && styles.dropdownOptionTextSelected,
                      ]}
                    >
                      {opt}
                    </Text>
                    {isSelected ? (
                      <View style={styles.dropdownCheckCircle}>
                        <Feather name="check" size={14} color="#FFFFFF" />
                      </View>
                    ) : (
                      <View style={styles.dropdownEmptyCircle} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <AppImagePickerBottomSheet
        visible={showReportPicker}
        title="Attach Report"
        subtitle="Take a photo or choose a prescription/report from your gallery"
        onSelectImage={(img: SelectedImage) => {
          updateForm((prev) => ({
            ...prev,
            eyesight: {
              ...prev.eyesight,
              attachedReport: img.fileName || img.path,
            },
          }));
          setShowReportPicker(false);
        }}
        onClose={() => setShowReportPicker(false)}
      />
    </View>
  );
};

export default HealthProfileInputScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background || '#0A111F',
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  sectionHeader: {
    color: '#F0913A',
    fontSize: RFValue(11),
    fontFamily: 'Roboto-Bold',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 14,
  },
  sectionHeaderSpaced: {
    marginTop: 22,
  },
  fieldGroup: {
    marginBottom: 16,
  },
  fieldLabel: {
    color: '#8E9BAE',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-Medium',
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 16,
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
  },
  pickerField: {
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerValueText: {
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
    fontFamily: 'Roboto-Medium',
  },
  pickerPlaceholderText: {
    color: '#60728B',
    fontFamily: 'Roboto-Regular',
  },
  iconInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 16,
  },
  inputLeftIcon: {
    marginRight: 10,
  },
  iconTextInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
    paddingVertical: 0,
  },
  dropdownOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  dropdownCard: {
    width: '100%',
    maxHeight: '70%',
    backgroundColor: '#101E31',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1C2F46',
    paddingVertical: 20,
    paddingHorizontal: 20,
  },
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#1A2D44',
  },
  dropdownTitle: {
    fontSize: RFValue(15.5),
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  dropdownSubtitle: {
    fontSize: RFValue(11.5),
    color: '#8E9BAE',
    marginTop: 2,
  },
  dropdownOptionsList: {
    marginTop: 8,
  },
  dropdownOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginVertical: 2,
  },
  dropdownOptionItemSelected: {
    backgroundColor: '#16283F',
  },
  dropdownOptionText: {
    fontSize: RFValue(13.5),
    color: '#CBD5E1',
    fontFamily: 'Roboto-Regular',
    flex: 1,
  },
  dropdownOptionTextSelected: {
    color: '#FFFFFF',
    fontFamily: 'Roboto-SemiBold',
  },
  dropdownCheckCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F0913A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dropdownEmptyCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#263C55',
  },
  phoneInputContainer: {
    flexDirection: 'row',
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    height: 50,
    overflow: 'hidden',
  },
  phoneCodeBox: {
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.08)',
  },
  phoneCodeText: {
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
    fontFamily: 'Roboto-SemiBold',
  },
  phoneTextInput: {
    flex: 1,
    paddingHorizontal: 14,
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
  },
  locationCard: {
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  locationLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationPinIcon: {
    marginRight: 10,
  },
  locationText: {
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
  },
  searchPickerField: {
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchPickerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchPickerText: {
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
  },
  inputSuffixText: {
    color: '#8E9BAE',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-Medium',
    marginLeft: 8,
  },
  inputErrorBorder: {
    borderColor: '#E5484D',
  },
  inputErrorText: {
    color: '#E5484D',
  },
  helperText: {
    color: '#60728B',
    fontSize: RFValue(11),
    marginTop: 6,
    marginLeft: 2,
  },
  chipsContainer: {
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    padding: 12,
    minHeight: 56,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A2F50',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  chipText: {
    color: '#FFFFFF',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-Medium',
  },
  chipCloseBtn: {
    marginLeft: 6,
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipCloseText: {
    color: '#8E9BAE',
    fontSize: RFValue(14),
    fontFamily: 'Roboto-SemiBold',
    lineHeight: 16,
  },
  addChipBtn: {
    marginTop: 8,
    paddingVertical: 4,
  },
  addChipBtnText: {
    color: '#60728B',
    fontSize: RFValue(12),
  },
  inlineAddContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  inlineAddInput: {
    flex: 1,
    backgroundColor: '#0B1E36',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 8,
    height: 38,
    paddingHorizontal: 12,
    color: '#FFFFFF',
    fontSize: RFValue(12),
  },
  inlineAddDoneBtn: {
    marginLeft: 8,
    backgroundColor: '#F0913A',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineAddDoneText: {
    color: '#FFFFFF',
    fontSize: RFValue(12),
    fontFamily: 'Roboto-SemiBold',
  },
  sideBySideRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  sideCol: {
    flex: 1,
  },
  datePickerCard: {
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 14,
    height: 50,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  datePickerValueText: {
    color: '#FFFFFF',
    fontSize: RFValue(13.5),
  },
  wearsPillsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  wearsPill: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#12243F',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  wearsPillActive: {
    backgroundColor: '#F0913A',
    borderColor: '#F0913A',
  },
  wearsPillText: {
    color: '#8E9BAE',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-Medium',
  },
  wearsPillTextActive: {
    color: '#FFFFFF',
    fontFamily: 'Roboto-Bold',
  },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: '#F0913A',
    borderStyle: 'dashed',
    backgroundColor: 'rgba(240, 145, 58, 0.05)',
    gap: 8,
    marginTop: 8,
    marginBottom: 10,
  },
  attachBtnText: {
    color: '#F0913A',
    fontSize: RFValue(13),
    fontFamily: 'Roboto-SemiBold',
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: Colors.background || '#0A111F',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
});

