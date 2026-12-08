import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { AppDialog } from '../../../components';
import { AccountSkeleton } from '../../../components/SkeletonLoader';
import { AuthMeUser } from '../../../services/authServices';
import { getProfile } from '../../../redux/features/mobileFlow/authSlice';
import {
  mapFamilyAccountRole,
  maskPhoneNumber,
  useOptionalRedux,
} from './profileHelpers';
import { LogoutConfirmationModal, LogoutOptions } from './LogoutConfirmationModal';

export interface AccountScreenProps {
  onBack?: () => void;
  onEditMobile?: () => void;
  onEditEmail?: () => void;
  onSelectFamily?: () => void;
  onLogout?: (options: LogoutOptions) => Promise<void> | void;
  onDeleteAccount?: () => void;
  mobileNumber?: string;
  email?: string;
  familyName?: string;
  familyRole?: string;
  accountId?: string;
}

export const AccountScreen: React.FC<AccountScreenProps> = ({
  onBack,
  onEditMobile,
  onEditEmail,
  onSelectFamily,
  onLogout,
  onDeleteAccount,
  mobileNumber: mobileNumberProp,
  email: emailProp,
  familyName: familyNameProp,
  familyRole: familyRoleProp,
  accountId: accountIdProp,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch, hasStore } = useOptionalRedux();

  const authUser = (reduxState?.auth?.user as AuthMeUser | null) ?? null;
  const profileLoading = reduxState?.auth?.profileLoading ?? false;

  const [refreshing, setRefreshing] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [infoDialog, setInfoDialog] = useState<{
    visible: boolean;
    title: string;
    description: string;
  }>({
    visible: false,
    title: '',
    description: '',
  });

  useEffect(() => {
    if (dispatch) {
      dispatch(getProfile());
    }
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

  const useStandaloneFallback = !hasStore;

  const hideSensitiveNumbers = authUser?.hideSensitiveNumbers ?? true;
  const mobileNumber =
    mobileNumberProp ??
    (authUser?.phoneNumber
      ? maskPhoneNumber(authUser.phoneNumber, hideSensitiveNumbers)
      : useStandaloneFallback
      ? '+91 98••• ••123'
      : 'Not added');

  const email =
    emailProp ??
    (authUser?.email
      ? authUser.email
      : useStandaloneFallback
      ? 'priya.sharma@example.com'
      : 'Not added');

  const resolvedFamilyName =
    familyNameProp ??
    authUser?.family?.name ??
    (useStandaloneFallback ? 'The Sharma Family' : '');
  const resolvedFamilyRole =
    familyRoleProp ??
    (authUser?.family?.myRole
      ? mapFamilyAccountRole(authUser.family.myRole)
      : useStandaloneFallback
      ? 'Owner'
      : '');

  const familyDisplay =
    resolvedFamilyName && resolvedFamilyRole
      ? `${resolvedFamilyName} · ${resolvedFamilyRole}`
      : resolvedFamilyName || resolvedFamilyRole || 'No family yet';

  const accountId =
    accountIdProp ??
    authUser?.accountCode ??
    (authUser?.id
      ? `HSQ-U-${String(authUser.id).slice(0, 8).toUpperCase()}`
      : useStandaloneFallback
      ? 'HSQ-U-30981'
      : '—');

  const handleMobilePress = () => {
    if (onEditMobile) {
      onEditMobile();
      return;
    }
    setInfoDialog({
      visible: true,
      title: 'Mobile number',
      description: authUser?.phoneNumber
        ? authUser.phoneVerifiedAt
          ? 'Your mobile number is verified and linked to OTP sign-in.'
          : 'Your mobile number is on file for this account.'
        : 'No mobile number is currently linked to this account.',
    });
  };

  const handleEmailPress = () => {
    if (onEditEmail) {
      onEditEmail();
      return;
    }
    setInfoDialog({
      visible: true,
      title: 'Email address',
      description: authUser?.email
        ? authUser.emailVerifiedAt
          ? 'Your email address is verified for account recovery and exports.'
          : 'Your email address is attached to this account.'
        : 'No email address is currently linked to this account.',
    });
  };

  const showInitialSkeleton =
    hasStore && profileLoading && !authUser && !mobileNumberProp;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.innerContent}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.circleButton}
            onPress={onBack}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Feather name="chevron-left" size={22} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.topBarTitle}>Account</Text>

          <View style={styles.circlePlaceholder} />
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + 32 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            dispatch ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor="#F0913A"
                colors={['#F0913A']}
              />
            ) : undefined
          }
        >
          {showInitialSkeleton ? (
            <AccountSkeleton />
          ) : (
            <>
              {/* Info Card */}
              <View style={styles.card}>
                <TouchableOpacity
                  style={styles.infoRow}
                  onPress={handleMobilePress}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Mobile number ${mobileNumber}`}
                >
                  <View style={styles.infoLeft}>
                    <Feather
                      name="phone"
                      size={18}
                      color="#8A97AB"
                      style={styles.rowIcon}
                    />
                    <View style={styles.textColumn}>
                      <Text style={styles.rowLabel}>Mobile number</Text>
                      <Text style={styles.rowValue}>{mobileNumber}</Text>
                    </View>
                  </View>
                  <Feather name="chevron-right" size={18} color="#5A6880" />
                </TouchableOpacity>

                <View style={styles.divider} />

                <TouchableOpacity
                  style={styles.infoRow}
                  onPress={handleEmailPress}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Email ${email}`}
                >
                  <View style={styles.infoLeft}>
                    <Feather
                      name="mail"
                      size={18}
                      color="#8A97AB"
                      style={styles.rowIcon}
                    />
                    <View style={styles.textColumn}>
                      <Text style={styles.rowLabel}>Email</Text>
                      <Text style={styles.rowValue}>{email}</Text>
                    </View>
                  </View>
                  <Feather name="chevron-right" size={18} color="#5A6880" />
                </TouchableOpacity>

                <View style={styles.divider} />

                <TouchableOpacity
                  style={styles.infoRow}
                  onPress={() => {
                    if (onSelectFamily) {
                      onSelectFamily();
                    } else {
                      setInfoDialog({
                        visible: true,
                        title: 'Family membership',
                        description: authUser?.family
                          ? `You belong to ${resolvedFamilyName} (${resolvedFamilyRole}).`
                          : 'You are not in a family group yet.',
                      });
                    }
                  }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`Family ${familyDisplay}`}
                >
                  <View style={styles.infoLeft}>
                    <Feather
                      name="users"
                      size={18}
                      color="#8A97AB"
                      style={styles.rowIcon}
                    />
                    <View style={styles.textColumn}>
                      <Text style={styles.rowLabel}>Family</Text>
                      <Text style={styles.rowValue}>{familyDisplay}</Text>
                    </View>
                  </View>
                  <Feather name="chevron-right" size={18} color="#5A6880" />
                </TouchableOpacity>
              </View>

              {/* Actions Card */}
              <View style={[styles.card, styles.actionsCard]}>
                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={() => setShowLogoutModal(true)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Log out"
                >
                  <View style={styles.actionLeft}>
                    <View style={[styles.iconBox, styles.logoutIconBox]}>
                      <Feather name="log-out" size={18} color="#F0913A" />
                    </View>
                    <Text style={styles.actionTitle}>Log out</Text>
                  </View>
                  <Feather name="chevron-right" size={18} color="#5A6880" />
                </TouchableOpacity>

                <View style={styles.divider} />

                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={onDeleteAccount}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Delete account"
                >
                  <View style={styles.actionLeft}>
                    <View style={[styles.iconBox, styles.deleteIconBox]}>
                      <Feather name="trash-2" size={18} color="#F06A6A" />
                    </View>
                    <Text style={styles.deleteTitle}>Delete account</Text>
                  </View>
                  <Feather name="chevron-right" size={18} color="#5A6880" />
                </TouchableOpacity>
              </View>

              {/* Account ID Footer */}
              <Text style={styles.footerText}>Account ID {accountId}</Text>
            </>
          )}
        </ScrollView>
      </View>

      {/* Logout Confirmation Modal */}
      <LogoutConfirmationModal
        visible={showLogoutModal}
        loading={loggingOut}
        onClose={() => {
          if (!loggingOut) {
            setShowLogoutModal(false);
          }
        }}
        onConfirmLogout={async (options) => {
          setLoggingOut(true);
          try {
            await onLogout?.(options);
          } finally {
            setLoggingOut(false);
            setShowLogoutModal(false);
          }
        }}
      />

      <AppDialog
        asModal={false}
        visible={infoDialog.visible}
        type="info"
        title={infoDialog.title}
        description={infoDialog.description}
        primaryButtonText="OK"
        onPrimaryPress={() =>
          setInfoDialog((prev) => ({ ...prev, visible: false }))
        }
        onClose={() =>
          setInfoDialog((prev) => ({ ...prev, visible: false }))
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
  innerContent: {
    flex: 1,
    paddingHorizontal: 24,
  },
  topBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0B1A2F',
    borderWidth: 1.5,
    borderColor: '#3A4556',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circlePlaceholder: {
    width: 44,
    height: 44,
  },
  topBarTitle: {
    fontSize: 20,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 10,
  },
  card: {
    backgroundColor: '#122440',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
  },
  actionsCard: {
    marginTop: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  infoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rowIcon: {
    marginRight: 14,
  },
  textColumn: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 13,
    color: '#8A97AB',
    marginBottom: 2,
  },
  rowValue: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  logoutIconBox: {
    borderColor: '#F0913A',
  },
  deleteIconBox: {
    borderColor: '#F06A6A',
  },
  actionTitle: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  deleteTitle: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#F06A6A',
  },
  footerText: {
    fontSize: 13,
    color: '#8A97AB',
    textAlign: 'center',
    marginTop: 20,
  },
});
