import React, { useState, useEffect } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  useAppDispatch,
  useAppSelector,
  fetchLifeProfileSectionThunk,
  updateLifeProfileSectionThunk,
  fetchLifeProfileSummaryThunk,
  fetchMedicinesThunk,
  giveConsentThunk,
  setLifeProfileConsent,
  setConsentDenied,
} from '../../../redux';
import { getMyMemberId } from '../../../units/AsyncStorageManager';
import { useMemberName } from '../../../hooks/useMemberName';
import HealthProfileInputScreen, {
  HealthProfileFormValues,
  DEFAULT_HEALTH_FORM_VALUES,
} from './HealthProfileInputScreen';
import HealthProfileDetailsScreen from './HealthProfileDetailsScreen';
import { getSectionVisibility } from '../../../components/VisibilityDropdown';
import {
  buildHealthPayload,
  mapBackendToHealthForm,
} from './healthPayloadUtils';
import { DocumentConsentModal } from '../components';
import { appAlert } from '../../../components/AppAlert';

export type HealthProfileMode = 'input' | 'details';

export interface HealthProfileData {
  doctor: string;
  clinicLocation: string;
  hospital: string;
  allergies: string[];
  conditions: string;
  medications: string;
  checkups: string;
  eyesight: string;
}

export const DEFAULT_HEALTH_DATA: HealthProfileData = {
  doctor: '',
  clinicLocation: '',
  hospital: '',
  allergies: [],
  conditions: '',
  medications: '',
  checkups: '',
  eyesight: '',
};

export interface HealthProfileScreenProps {
  memberId?: string;
  initialData?: Partial<HealthProfileFormValues | HealthProfileData>;
  initialMode?: HealthProfileMode;
  userName?: string;
  onBack?: () => void;
  onSave?: (data: HealthProfileFormValues) => void;
  onAddMedicine?: () => void;
  onMedicinePress?: (medicineId: string) => void;
  onDoctorPress?: () => void;
  onClinicPress?: () => void;
  onHospitalPress?: () => void;
  onAddAllergy?: () => void;
  onCheckupsPress?: () => void;
  onEyesightPress?: () => void;
}

const HealthProfileScreen: React.FC<HealthProfileScreenProps> = ({
  memberId,
  initialData,
  initialMode = 'input',
  userName: userNameProp,
  onBack,
  onSave,
  onAddMedicine,
  onMedicinePress,
  onDoctorPress,
  onClinicPress,
  onHospitalPress,
  onAddAllergy,
  onCheckupsPress,
  onEyesightPress,
}) => {
  const dispatch = useAppDispatch();
  let navigation: any = null;
  try {
    navigation = useNavigation();
  } catch {
    navigation = null;
  }

  const authUser = useAppSelector((state) => state.auth?.user || state.emailAuth?.user);
  const familyState = useAppSelector((state) => (state as any).family);
  const lifeProfileHealth = useAppSelector((state) => state.lifeProfile?.health);
  const lifeProfileFull = useAppSelector((state) => state.lifeProfile?.full);
  const consent = useAppSelector((state) => state.lifeProfile?.consent);
  const consentDenied = useAppSelector((state) => state.lifeProfile?.consentDenied);

  const resolvedMemberId =
    memberId ||
    familyState?.myMemberId ||
    familyState?.family?.myMemberId ||
    authUser?.memberId ||
    authUser?.myMemberId ||
    authUser?.id ||
    authUser?._id ||
    'me';

  const { firstName } = useMemberName(resolvedMemberId);
  const userName = userNameProp || firstName;

  // Fetch health section and medicines list
  useEffect(() => {
    if (resolvedMemberId && resolvedMemberId !== 'me') {
      dispatch(
        fetchLifeProfileSectionThunk({
          memberId: resolvedMemberId,
          section: 'health',
        })
      );
      dispatch(fetchMedicinesThunk({ memberId: resolvedMemberId }));
    }
  }, [dispatch, resolvedMemberId]);

  const [currentMode, setCurrentMode] = useState<HealthProfileMode>(initialMode);
  const [isSaving, setIsSaving] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [consentLoading, setConsentLoading] = useState(false);

  // Auto-prompt permission modal if consent is loaded and healthAndId is false
  useEffect(() => {
    const hasConsent = consent?.healthAndId === true;
    if (consent && !hasConsent && !consentDenied) {
      setShowConsentModal(true);
    }
  }, [consent, consentDenied]);

  const handleAllowConsent = async () => {
    try {
      setConsentLoading(true);
      const targetMemberId =
        resolvedMemberId && resolvedMemberId !== 'me' ? resolvedMemberId : undefined;

      console.log('[HealthProfile Consent] Giving HEALTH_AND_ID consent for memberId:', targetMemberId);
      await dispatch(
        giveConsentThunk({
          kind: 'HEALTH_AND_ID',
          ...(targetMemberId ? { memberId: targetMemberId } : {}),
        })
      ).unwrap();

      try {
        await dispatch(
          giveConsentThunk({
            kind: 'DOCUMENT_READING',
          })
        ).unwrap();
      } catch (err) {
        console.log('[HealthProfile Consent] DOCUMENT_READING note:', err);
      }

      dispatch(setLifeProfileConsent({ healthAndId: true, canGive: true }));
      dispatch(setConsentDenied(false));
      setShowConsentModal(false);
    } catch (error: any) {
      console.log('[HealthProfile Consent] Error giving consent:', error);
      {
        appAlert(
          'Permission Notice',
          error?.message || 'Could not record permission right now. Please try again.'
        );
      }
    } finally {
      setConsentLoading(false);
    }
  };

  const handleDenyConsent = () => {
    console.log('[HealthProfile Consent] User denied consent -> returning to MyLifeProfile');
    dispatch(setConsentDenied(true));
    setShowConsentModal(false);
    if (onBack) {
      onBack();
    } else if (navigation?.canGoBack?.()) {
      navigation.goBack();
    }
  };
  const [formData, setFormData] = useState<HealthProfileFormValues>(() => {
    if (initialData && 'doctor' in initialData && typeof initialData.doctor === 'object') {
      return {
        ...DEFAULT_HEALTH_FORM_VALUES,
        ...(initialData as HealthProfileFormValues),
      };
    }
    return DEFAULT_HEALTH_FORM_VALUES;
  });

  // Sync incoming backend health data into formData
  useEffect(() => {
    const rawHealth =
      lifeProfileHealth?.data?.health ||
      lifeProfileHealth?.health ||
      lifeProfileHealth?.data ||
      lifeProfileHealth;

    if (
      rawHealth &&
      (rawHealth.primaryDoctor ||
        rawHealth.doctorPhone ||
        rawHealth.clinicName ||
        rawHealth.doctorClinicLocation ||
        rawHealth.preferredHospital ||
        rawHealth.allergies?.length)
    ) {
      const mapped = mapBackendToHealthForm(rawHealth);
      setFormData(mapped);
    }
  }, [lifeProfileHealth]);

  const handleInputSave = async (savedValues: HealthProfileFormValues) => {
    setIsSaving(true);
    setFormData(savedValues);

    let targetMemberId = resolvedMemberId;
    if (!targetMemberId || targetMemberId === 'me') {
      const storedMemberId = await getMyMemberId();
      if (storedMemberId) {
        targetMemberId = storedMemberId;
      }
    }

    const payload = buildHealthPayload(savedValues);
    console.log('====================================');
    console.log('[HealthProfile] Submitting PATCH /life-profile with health payload:');
    console.log(`[HealthProfile] Target MemberId: ${targetMemberId}`);
    console.log(JSON.stringify({ health: payload }, null, 2));
    console.log('====================================');

    try {
      const response = await dispatch(
        updateLifeProfileSectionThunk({
          memberId: targetMemberId,
          payload: { health: payload },
        })
      ).unwrap();

      console.log('====================================');
      console.log('[HealthProfile] Health Section Saved Successfully:');
      console.log(JSON.stringify(response, null, 2));
      console.log('====================================');

      // Refresh full profile & health section
      try {
        await Promise.all([
          dispatch(fetchLifeProfileSummaryThunk({ memberId: targetMemberId })),
          dispatch(fetchLifeProfileSectionThunk({ memberId: targetMemberId, section: 'health' })),
          dispatch(fetchMedicinesThunk({ memberId: targetMemberId })),
        ]);
      } catch (err) {
        console.log('[HealthProfile] Error refreshing health profile:', err);
      }

      // Transition to details screen so user sees saved data & can add medicines
      setCurrentMode('details');
    } catch (error: any) {
      console.log('[HealthProfile] Save Error:', error);
      {
        appAlert(
          'Save Failed',
          Array.isArray(error)
            ? error.join('\n')
            : error?.message || error || 'Failed to save health profile.'
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (currentMode === 'details') {
    return (
      <View style={{ flex: 1 }}>
        <HealthProfileDetailsScreen
          data={formData}
          userName={userName}
          memberId={resolvedMemberId}
          onBack={() => {
            if (onBack) {
              onBack();
            } else {
              setCurrentMode('input');
            }
          }}
          onEditPress={() => setCurrentMode('input')}
          onAddMedicine={onAddMedicine}
          onMedicinePress={onMedicinePress}
          onDoctorPress={onDoctorPress}
          onClinicPress={onClinicPress}
          onHospitalPress={onHospitalPress}
          onCheckupsPress={onCheckupsPress}
          onEyesightPress={onEyesightPress}
        />
        <DocumentConsentModal
          visible={showConsentModal}
          loading={consentLoading}
          userName={userName}
          onAllow={handleAllowConsent}
          onDeny={handleDenyConsent}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <HealthProfileInputScreen
        initialValues={{
          ...formData,
          // Saved in the profile's privacy block (the section response carries it too).
          visibility:
            formData.visibility ??
            getSectionVisibility(
              (lifeProfileHealth as any)?.privacy ? lifeProfileHealth : lifeProfileFull,
              'health',
            ),
        }}
        userName={userName}
        onClose={() => {
          // If details exist (e.g. user entered edit mode from details), return to details
          const rawHealth =
            lifeProfileHealth?.data?.health ||
            lifeProfileHealth?.health ||
            lifeProfileHealth?.data ||
            lifeProfileHealth;
          const hasSavedHealth = !!(
            rawHealth?.primaryDoctor ||
            rawHealth?.doctorPhone ||
            rawHealth?.clinicName ||
            rawHealth?.doctorClinicLocation ||
            rawHealth?.preferredHospital ||
            rawHealth?.allergies?.length
          );
          if (hasSavedHealth) {
            setCurrentMode('details');
          } else if (onBack) {
            onBack();
          }
        }}
        onSave={handleInputSave}
      />
      <DocumentConsentModal
        visible={showConsentModal}
        loading={consentLoading}
        userName={userName}
        onAllow={handleAllowConsent}
        onDeny={handleDenyConsent}
      />
    </View>
  );
};

export default HealthProfileScreen;
