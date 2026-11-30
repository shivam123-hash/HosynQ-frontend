import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Image,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import {
  AppCalendarDatePickerModal,
  AppDialog,
  KeyboardAvoidingWrapper,
} from '../../../components';
import {
  ChooseAvatarBottomSheet,
  AvatarSelection,
  AVATAR_COLOR_OPTIONS,
} from '../../BasicProfileScreens/components';
import {
  AuthMeUser,
  UpdateProfilePayload,
} from '../../../services/authServices';
import { getProfile } from '../../../redux/features/mobileFlow/authSlice';
import {
  updateBasicProfile,
  uploadAvatar,
} from '../../../redux/features/baseProfileSet/baseProfileSlice';
import {
  PROFILE_FAMILY_ROLE_OPTIONS,
  PROFILE_GENDER_OPTIONS,
  extractIsoDate,
  formatProfileDob,
  mapFamilyAccountRole,
  maskPhoneNumber,
  resolveAvatarBgColor,
  useOptionalRedux,
} from './profileHelpers';

export type EditProfileFocusField = 'name' | 'dob' | 'relationship';

export interface EditProfileScreenProps {
  onBack?: () => void;
  onSaved?: (updatedUser?: AuthMeUser | null) => void;
  focusField?: EditProfileFocusField;
  /** Optional explicit user object (useful for tests/previews without Redux) */
  initialUser?: Partial<AuthMeUser> | null;
  /** Optional override handler when saving without Redux */
  onSubmitProfile?: (payload: UpdateProfilePayload) => Promise<void> | void;
}

export const EditProfileScreen: React.FC<EditProfileScreenProps> = ({
  onBack,
  onSaved,
  focusField,
  initialUser,
  onSubmitProfile,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch } = useOptionalRedux();

  const authUser: AuthMeUser | null =
    (reduxState?.auth?.user as AuthMeUser | null) ??
    (initialUser as AuthMeUser | null) ??
    null;

  const isSaving = reduxState?.baseProfile?.profileLoading ?? false;
  const isAvatarUploading = reduxState?.baseProfile?.avatarLoading ?? false;

  const initialFullName = (authUser?.fullName || '').trim();
  const initialGender = (authUser?.gender || '').trim();
  const initialFamilyRole = (authUser?.familyRole || '').trim();
  const initialBirthDateIso = extractIsoDate(
    authUser?.birthDate || authUser?.lifeProfile?.birthDate || null
  );

  const [fullName, setFullName] = useState(initialFullName);
  const [gender, setGender] = useState(initialGender);
  const [familyRole, setFamilyRole] = useState(initialFamilyRole);
  const [birthDateIso, setBirthDateIso] = useState(initialBirthDateIso);

  const [refreshing, setRefreshing] = useState(false);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [dobPickerVisible, setDobPickerVisible] = useState(false);
  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<{
    visible: boolean;
    type: 'info' | 'warning';
    title: string;
    description: string;
  }>({
    visible: false,
    type: 'info',
    title: '',
    description: '',
  });

  const nameInputRef = useRef<any>(null);
  const roleInputRef = useRef<any>(null);
  const didInitRef = useRef(false);

  // Sync form fields when user loads from GET /auth/me (without wiping active edits)
  useEffect(() => {
    if (!authUser) return;
    if (!didInitRef.current) {
      setFullName((authUser.fullName || '').trim());
      setGender((authUser.gender || '').trim());
      setFamilyRole((authUser.familyRole || '').trim());
      setBirthDateIso(
        extractIsoDate(
          authUser.birthDate || authUser.lifeProfile?.birthDate || null
        )
      );
      didInitRef.current = true;
    }
  }, [authUser]);

  // Honor focusField deep link from MyProfileScreen rows
  useEffect(() => {
    if (!focusField) return;
    const timer = setTimeout(() => {
      if (focusField === 'name') {
        nameInputRef.current?.focus();
      } else if (focusField === 'dob' && authUser?.family) {
        setDobPickerVisible(true);
      } else if (focusField === 'relationship') {
        roleInputRef.current?.focus();
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [focusField, authUser?.family]);

  const handleRefresh = useCallback(async () => {
    if (!dispatch) return;
    setRefreshing(true);
    try {
      const refreshed: any = await dispatch(getProfile()).unwrap();
      if (refreshed) {
        setFullName((refreshed.fullName || '').trim());
        setGender((refreshed.gender || '').trim());
        setFamilyRole((refreshed.familyRole || '').trim());
        setBirthDateIso(
          extractIsoDate(
            refreshed.birthDate || refreshed.lifeProfile?.birthDate || null
          )
        );
      }
    } catch (err) {
      console.log('[EditProfileScreen] Refresh failed:', err);
    } finally {
      setRefreshing(false);
    }
  }, [dispatch]);

  const hasFamily = !!authUser?.family;
  const hideSensitiveNumbers = authUser?.hideSensitiveNumbers ?? true;
  const maskedPhone = useMemo(
    () => maskPhoneNumber(authUser?.phoneNumber, hideSensitiveNumbers),
    [authUser?.phoneNumber, hideSensitiveNumbers]
  );

  const currentAvatarSelection: AvatarSelection | null = useMemo(() => {
    if (authUser?.avatarUrl) {
      return { type: 'image', uri: authUser.avatarUrl };
    }
    const colorKey = authUser?.avatarColor || 'amber';
    const opt =
      AVATAR_COLOR_OPTIONS.find((c) => c.key === colorKey) ||
      AVATAR_COLOR_OPTIONS[0];
    return {
      type: 'color',
      color: opt.hex,
      colorKey: opt.key,
      initial: (fullName || authUser?.fullName || 'U')
        .trim()
        .charAt(0)
        .toUpperCase(),
    };
  }, [authUser?.avatarUrl, authUser?.avatarColor, authUser?.fullName, fullName]);

  const handleSaveAvatar = async (selection: AvatarSelection) => {
    if (!dispatch) {
      setAvatarSheetVisible(false);
      return;
    }
    try {
      const formData = new FormData();
      if (selection.type === 'image') {
        const uriParts = selection.uri.split('.');
        const fileType = uriParts[uriParts.length - 1] || 'jpg';
        formData.append('avatar', {
          uri: selection.uri,
          name: selection.fileName || `avatar_${Date.now()}.${fileType}`,
          type: selection.mime || `image/${fileType === 'jpg' ? 'jpeg' : fileType}`,
        } as any);
      } else {
        formData.append('avatarColor', selection.colorKey);
      }
      await dispatch(uploadAvatar(formData)).unwrap();
      setAvatarSheetVisible(false);
    } catch (err: any) {
      setAvatarSheetVisible(false);
      setDialogState({
        visible: true,
        type: 'warning',
        title: 'Unable to update photo',
        description:
          typeof err === 'string'
            ? err
            : 'Please check your connection and try again.',
      });
    }
  };

  const handleSave = async () => {
    setValidationError(null);
    const trimmedName = fullName.trim();
    const trimmedRole = familyRole.trim();

    if (!trimmedName) {
      setValidationError('Please enter your full name.');
      nameInputRef.current?.focus();
      return;
    }
    if (trimmedName.length > 100) {
      setValidationError('Name must be 100 characters or fewer.');
      return;
    }
    if (trimmedRole.length > 50) {
      setValidationError('Family role must be 50 characters or fewer.');
      return;
    }
    if (birthDateIso && !/^\d{4}-\d{2}-\d{2}$/.test(birthDateIso)) {
      setValidationError('Date of birth must be in YYYY-MM-DD format.');
      return;
    }

    const payload: UpdateProfilePayload = {
      fullName: trimmedName,
    };
    if (gender.trim()) {
      payload.gender = gender.trim();
    }
    if (trimmedRole) {
      payload.familyRole = trimmedRole;
    }
    if (hasFamily && birthDateIso) {
      payload.birthDate = birthDateIso;
    }

    setLocalSubmitting(true);
    try {
      if (onSubmitProfile) {
        await onSubmitProfile(payload);
        onSaved?.(authUser);
        onBack?.();
        return;
      }

      if (!dispatch) {
        onSaved?.(authUser);
        onBack?.();
        return;
      }

      const response = await dispatch(updateBasicProfile(payload)).unwrap();
      onSaved?.(response?.user ?? null);
      onBack?.();
    } catch (err: any) {
      const msg =
        typeof err === 'string'
          ? err
          : err?.message || 'Unable to save profile changes right now.';
      setValidationError(msg);
    } finally {
      setLocalSubmitting(false);
    }
  };

  const displayName = fullName.trim() || authUser?.fullName || 'Your profile';
  const accountRoleLabel = authUser?.family
    ? `${mapFamilyAccountRole(authUser.family.myRole)} · ${
        authUser.family.name || 'Your family'
      }`
    : 'Personal account';

  const avatarBg = resolveAvatarBgColor(authUser?.avatarColor);
  const avatarInitial = displayName.charAt(0).toUpperCase() || 'U';
  const busy = isSaving || localSubmitting;
  const dobDisplay = birthDateIso ? formatProfileDob(birthDateIso) : '';

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top, 20) + 8 }]}>
      <StatusBar barStyle="light-content" />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={onBack}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Feather name="chevron-left" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.topBarTitle}>Edit profile</Text>

        <View style={styles.topBarRightSlot}>
          {busy ? <ActivityIndicator size="small" color="#F0923A" /> : null}
        </View>
      </View>

      <KeyboardAvoidingWrapper
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          dispatch ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#F0923A"
              colors={['#F0923A']}
            />
          ) : undefined
        }
      >
        {/* Avatar Section */}
        <View style={styles.avatarSection}>
          <View style={styles.avatarWrapper}>
            <TouchableOpacity
              onPress={() => setAvatarSheetVisible(true)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
            >
              {authUser?.avatarUrl ? (
                <Image
                  source={{ uri: authUser.avatarUrl }}
                  style={styles.avatarImage}
                />
              ) : (
                <View style={[styles.avatarCircle, { backgroundColor: avatarBg }]}>
                  <Text style={styles.avatarInitial}>{avatarInitial}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cameraBadge}
              onPress={() => setAvatarSheetVisible(true)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Change photo"
            >
              <Feather name="camera" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <Text style={styles.profileName}>{displayName}</Text>
          <Text style={styles.profileSubtitle}>{accountRoleLabel}</Text>
        </View>

        {validationError ? (
          <View style={styles.errorBanner}>
            <Feather
              name="alert-circle"
              size={16}
              color="#F26B6B"
              style={{ marginRight: 8 }}
            />
            <Text style={styles.errorBannerText}>{validationError}</Text>
          </View>
        ) : null}

        {/* Editable Details Card */}
        <View style={styles.card}>
          {/* Full Name */}
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Full name</Text>
            <View style={styles.inputBox}>
              <Feather name="user" size={17} color="#8A97AB" style={styles.inputIcon} />
              <TextInput
                ref={nameInputRef}
                value={fullName}
                onChangeText={(text) => {
                  setFullName(text);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Enter your full name"
                placeholderTextColor="#5D6C83"
                maxLength={100}
                style={styles.textInput}
                autoCapitalize="words"
                returnKeyType="done"
                accessibilityLabel="Full name input"
              />
            </View>
          </View>

          <View style={styles.divider} />

          {/* Date of Birth */}
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Date of birth</Text>
            <TouchableOpacity
              style={[
                styles.selectorBox,
                !hasFamily && styles.selectorBoxDisabled,
              ]}
              onPress={() => {
                if (!hasFamily) {
                  setDialogState({
                    visible: true,
                    type: 'info',
                    title: 'Family required for date of birth',
                    description:
                      'Join or create a family before adding a date of birth to your profile.',
                  });
                  return;
                }
                setDobPickerVisible(true);
              }}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Select date of birth"
            >
              <Feather
                name="gift"
                size={17}
                color={hasFamily ? '#8A97AB' : '#4E5D73'}
                style={styles.inputIcon}
              />
              <Text
                style={[
                  styles.selectorValue,
                  !dobDisplay && styles.selectorPlaceholder,
                  !hasFamily && styles.selectorDisabledText,
                ]}
              >
                {dobDisplay || 'Select date of birth'}
              </Text>
              <Feather
                name="calendar"
                size={17}
                color={hasFamily ? '#F0923A' : '#4E5D73'}
              />
            </TouchableOpacity>
            {!hasFamily ? (
              <Text style={styles.helperText}>
                Join or create a family before adding a date of birth.
              </Text>
            ) : null}
          </View>

          <View style={styles.divider} />

          {/* Gender */}
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>Gender</Text>
            <View style={styles.chipsWrap}>
              {PROFILE_GENDER_OPTIONS.map((option) => {
                const selected =
                  gender.trim().toLowerCase() === option.toLowerCase();
                return (
                  <TouchableOpacity
                    key={option}
                    style={[styles.chip, selected && styles.chipActive]}
                    onPress={() => setGender(option)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextActive,
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.divider} />

          {/* Relationship / In the family */}
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>In the family</Text>
            <View style={styles.inputBox}>
              <Feather
                name="users"
                size={17}
                color="#8A97AB"
                style={styles.inputIcon}
              />
              <TextInput
                ref={roleInputRef}
                value={familyRole}
                onChangeText={(text) => {
                  setFamilyRole(text);
                  if (validationError) setValidationError(null);
                }}
                placeholder="e.g. Mother, Father, Parent"
                placeholderTextColor="#5D6C83"
                maxLength={50}
                style={styles.textInput}
                autoCapitalize="words"
                returnKeyType="done"
                accessibilityLabel="In the family role input"
              />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.roleChipsRow}
            >
              {PROFILE_FAMILY_ROLE_OPTIONS.map((roleOption) => {
                const selected =
                  familyRole.trim().toLowerCase() === roleOption.toLowerCase();
                return (
                  <TouchableOpacity
                    key={roleOption}
                    style={[styles.chip, selected && styles.chipActive]}
                    onPress={() => setFamilyRole(roleOption)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextActive,
                      ]}
                    >
                      {roleOption}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>

        {/* Verified Contact Info Card (Read-only) */}
        <Text style={styles.sectionHeader}>ACCOUNT CONTACT DETAILS</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.readOnlyRow}
            onPress={() =>
              setDialogState({
                visible: true,
                type: 'info',
                title: 'Mobile number is managed separately',
                description:
                  'Your verified mobile number is tied to account sign-in and verification settings.',
              })
            }
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Mobile number read-only"
          >
            <View style={styles.rowIconBox}>
              <Feather name="phone" size={18} color="#8A97AB" />
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowLabel}>Mobile number</Text>
              <Text style={styles.rowValue}>
                {authUser?.phoneVerifiedAt && authUser?.phoneNumber
                  ? `${maskedPhone} · Verified`
                  : maskedPhone}
              </Text>
            </View>
            <Feather name="lock" size={15} color="#5D6C83" />
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.readOnlyRow}
            onPress={() =>
              setDialogState({
                visible: true,
                type: 'info',
                title: 'Email is managed separately',
                description:
                  'Your email address is linked through email verification settings.',
              })
            }
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Email read-only"
          >
            <View style={styles.rowIconBox}>
              <Feather name="mail" size={18} color="#8A97AB" />
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowLabel}>Email</Text>
              <Text style={styles.rowValue}>
                {authUser?.email
                  ? authUser?.emailVerifiedAt
                    ? `${authUser.email} · Verified`
                    : authUser.email
                  : 'Not added'}
              </Text>
            </View>
            <Feather name="lock" size={15} color="#5D6C83" />
          </TouchableOpacity>
        </View>

        {/* Primary CTA */}
        <TouchableOpacity
          style={[styles.saveBtn, busy && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={busy}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Save changes"
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>Save changes</Text>
          )}
        </TouchableOpacity>
      </KeyboardAvoidingWrapper>

      {/* Date of Birth Calendar Picker */}
      <AppCalendarDatePickerModal
        visible={dobPickerVisible}
        title="Date of birth"
        initialDate={birthDateIso || '1990-01-01'}
        maximumDate={new Date()}
        minimumDate={new Date(1900, 0, 1)}
        onConfirm={(_date, _formatted, isoDate) => {
          setBirthDateIso(isoDate);
          setDobPickerVisible(false);
          if (validationError) setValidationError(null);
        }}
        onClose={() => setDobPickerVisible(false)}
      />

      {/* Avatar Picker Bottom Sheet */}
      <ChooseAvatarBottomSheet
        visible={avatarSheetVisible}
        fullName={displayName}
        currentAvatar={currentAvatarSelection}
        loading={isAvatarUploading}
        onClose={() => setAvatarSheetVisible(false)}
        onSaveAvatar={handleSaveAvatar}
      />

      {/* Informational / Error Dialog */}
      <AppDialog
        asModal={false}
        visible={dialogState.visible}
        type={dialogState.type}
        title={dialogState.title}
        description={dialogState.description}
        primaryButtonText="Got it"
        onPrimaryPress={() =>
          setDialogState((prev) => ({ ...prev, visible: false }))
        }
        onClose={() =>
          setDialogState((prev) => ({ ...prev, visible: false }))
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1A2F',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: '#0B1A2F',
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#233348',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  topBarTitle: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  topBarRightSlot: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#5C3A21',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1.5,
    borderColor: '#294060',
  },
  avatarInitial: {
    fontSize: 34,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F0923A',
    borderWidth: 2,
    borderColor: '#0B1A2F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  profileSubtitle: {
    fontSize: 14,
    color: '#8A97AB',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(242, 107, 107, 0.14)',
    borderWidth: 1,
    borderColor: '#F26B6B',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 16,
  },
  errorBannerText: {
    flex: 1,
    color: '#F7A8A8',
    fontSize: 13,
    fontFamily: 'Roboto-Medium',
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 20,
  },
  fieldBlock: {
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  fieldLabel: {
    fontSize: 12,
    fontFamily: 'Roboto-Medium',
    color: '#8A97AB',
    marginBottom: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B1A2F',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#233856',
    paddingHorizontal: 12,
    minHeight: 46,
  },
  inputIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    paddingVertical: 10,
  },
  selectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B1A2F',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#233856',
    paddingHorizontal: 12,
    minHeight: 46,
  },
  selectorBoxDisabled: {
    opacity: 0.6,
  },
  selectorValue: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
  selectorPlaceholder: {
    color: '#5D6C83',
    fontFamily: 'Roboto-Regular',
  },
  selectorDisabledText: {
    color: '#738299',
  },
  helperText: {
    fontSize: 12,
    color: '#F0923A',
    marginTop: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roleChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#233856',
    backgroundColor: '#0B1A2F',
  },
  chipActive: {
    borderColor: '#F0923A',
    backgroundColor: 'rgba(240, 146, 58, 0.16)',
  },
  chipText: {
    fontSize: 13,
    fontFamily: 'Roboto-Medium',
    color: '#8A97AB',
  },
  chipTextActive: {
    color: '#F0923A',
    fontFamily: 'Roboto-SemiBold',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
  },
  sectionHeader: {
    fontSize: 11,
    fontFamily: 'Roboto-Bold',
    color: '#5D6C83',
    letterSpacing: 1,
    marginBottom: 10,
    marginLeft: 4,
  },
  readOnlyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  rowIconBox: {
    width: 28,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  rowInfo: {
    flex: 1,
    marginLeft: 10,
  },
  rowLabel: {
    fontSize: 12,
    color: '#8A97AB',
    marginBottom: 3,
  },
  rowValue: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: '#CBD5E1',
  },
  saveBtn: {
    backgroundColor: '#F0923A',
    borderRadius: 16,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnDisabled: {
    opacity: 0.7,
  },
  saveBtnText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
});

export default EditProfileScreen;
