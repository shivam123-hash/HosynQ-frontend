import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Image,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { MyProfileSkeleton } from '../../../components/SkeletonLoader';
import { AuthMeUser } from '../../../services/authServices';
import { getProfile } from '../../../redux/features/mobileFlow/authSlice';
import {
  formatProfileDob,
  mapFamilyAccountRole,
  maskPhoneNumber,
  resolveAvatarBgColor,
  useOptionalRedux,
} from './profileHelpers';

export interface MyProfileScreenProps {
  onBack?: () => void;
  onEdit?: () => void;
  onOpenLifeProfile?: (memberId?: string) => void;
  onEditField?: (field: string) => void;
  userName?: string;
  role?: string;
  familyName?: string;
  phoneNumber?: string;
  email?: string;
  dateOfBirth?: string;
  relationship?: string;
  lifeProfileCompletion?: number;
}

export const MyProfileScreen: React.FC<MyProfileScreenProps> = ({
  onBack,
  onEdit,
  onOpenLifeProfile,
  userName: userNameProp,
  role: roleProp,
  familyName: familyNameProp,
  phoneNumber: phoneNumberProp,
  email: emailProp,
  dateOfBirth: dateOfBirthProp,
  relationship: relationshipProp,
  lifeProfileCompletion: completionProp,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch, hasStore } = useOptionalRedux();

  const authUser = (reduxState?.auth?.user as AuthMeUser | null) ?? null;
  const profileLoading = reduxState?.auth?.profileLoading ?? false;

  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!dispatch) return;
    dispatch(getProfile());
  }, [dispatch]);

  const handleRefresh = useCallback(async () => {
    if (!dispatch) return;
    setRefreshing(true);
    try {
      await dispatch(getProfile());
    } finally {
      setRefreshing(false);
    }
  }, [dispatch]);

  // Fall back to sample props ONLY when rendered outside Redux without overrides (unit tests)
  const useStandaloneFallback = !hasStore;

  const userName =
    userNameProp ??
    authUser?.fullName ??
    (useStandaloneFallback ? 'Priya Sharma' : 'Your profile');

  const role =
    roleProp ??
    (authUser?.family
      ? mapFamilyAccountRole(authUser.family.myRole)
      : useStandaloneFallback
      ? 'Owner'
      : '');

  const familyName =
    familyNameProp ??
    authUser?.family?.name ??
    (useStandaloneFallback ? 'The Sharma Family' : '');

  const subtitleText =
    role && familyName
      ? `${role} · ${familyName}`
      : familyName || role || 'Personal account';

  const hideSensitiveNumbers = authUser?.hideSensitiveNumbers ?? true;
  const computedPhone = authUser?.phoneNumber
    ? `${maskPhoneNumber(authUser.phoneNumber, hideSensitiveNumbers)}${
        authUser.phoneVerifiedAt ? ' · Verified' : ''
      }`
    : useStandaloneFallback
    ? '+91 98••• ••123 · Verified'
    : 'Not added';
  const phoneNumber = phoneNumberProp ?? computedPhone;

  const computedEmail = authUser?.email
    ? `${authUser.email}${authUser.emailVerifiedAt ? ' · Verified' : ''}`
    : useStandaloneFallback
    ? 'priya.sharma@example.com'
    : 'Not added';
  const email = emailProp ?? computedEmail;

  const computedDob =
    formatProfileDob(authUser?.birthDate || authUser?.lifeProfile?.birthDate) ||
    (useStandaloneFallback ? '8 Aug 1988' : 'Add date of birth');
  const dateOfBirth = dateOfBirthProp ?? computedDob;

  const relationship =
    relationshipProp ??
    authUser?.familyRole ??
    (useStandaloneFallback ? 'Mother' : 'Not set');

  const completionPct =
    completionProp ??
    authUser?.lifeProfile?.completionPercentage ??
    (useStandaloneFallback ? 70 : 0);

  const avatarBg = resolveAvatarBgColor(authUser?.avatarColor);
  const avatarInitial = (userName || 'U').trim().charAt(0).toUpperCase() || 'U';

  const showInitialSkeleton = hasStore && profileLoading && !authUser && !userNameProp;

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

        <Text style={styles.topBarTitle}>My profile</Text>

        <TouchableOpacity
          style={styles.circleBtn}
          onPress={onEdit}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
        >
          <Feather name="edit-2" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 32 },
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
        {showInitialSkeleton ? (
          <MyProfileSkeleton />
        ) : (
          <>
            {/* Avatar Section (read-only; edit photo/avatar via Edit profile screen) */}
            <View style={styles.avatarSection}>
              <View style={styles.avatarWrapper}>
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
              </View>

              <Text style={styles.profileName}>{userName}</Text>
              <Text style={styles.profileSubtitle}>{subtitleText}</Text>
            </View>

            {/* Profile Information Card (read-only; edit via top-right edit icon) */}
            <View style={styles.card}>
              <ProfileRow icon="user" label="Name" value={userName} />
              <View style={styles.divider} />

              <ProfileRow
                icon="phone"
                label="Mobile number"
                value={phoneNumber}
              />
              <View style={styles.divider} />

              <ProfileRow icon="mail" label="Email" value={email} />
              <View style={styles.divider} />

              <ProfileRow
                icon="gift"
                label="Date of birth"
                value={dateOfBirth}
              />
              <View style={styles.divider} />

              <ProfileRow
                icon="users"
                label="In the family"
                value={relationship}
              />
            </View>

            {/* My Life Profile Entry Card */}
            <TouchableOpacity
              style={styles.lifeProfileCard}
              onPress={() => onOpenLifeProfile?.(authUser?.lifeProfile?.memberId)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Open My Life Profile"
            >
              <View style={styles.lifeProfileIconBox}>
                <Feather name="credit-card" size={20} color="#5B9BF1" />
              </View>
              <View style={styles.lifeProfileInfo}>
                <Text style={styles.lifeProfileTitle}>My Life Profile</Text>
                <Text style={styles.lifeProfileSubtitle}>
                  Health, documents and more · {completionPct}% complete
                </Text>
              </View>
              <Feather name="chevron-right" size={20} color="#5D6C83" />
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
};

interface ProfileRowProps {
  icon: string;
  label: string;
  value: string;
}

const ProfileRow: React.FC<ProfileRowProps> = ({ icon, label, value }) => (
  <View
    style={styles.row}
    accessibilityLabel={`${label}: ${value}`}
  >
    <View style={styles.rowIconBox}>
      <Feather name={icon as any} size={20} color="#8A97AB" />
    </View>
    <View style={styles.rowInfo}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  </View>
);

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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 28,
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 14,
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
  card: {
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
    marginBottom: 18,
  },
  row: {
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
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
    marginLeft: 54,
  },
  lifeProfileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#122440',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F3352',
    padding: 16,
  },
  lifeProfileIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#5B9BF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lifeProfileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  lifeProfileTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-SemiBold',
    color: '#FFFFFF',
    marginBottom: 3,
  },
  lifeProfileSubtitle: {
    fontSize: 13,
    color: '#8A97AB',
  },
});
