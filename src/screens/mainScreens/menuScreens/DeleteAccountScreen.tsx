import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { AppDialog } from '../../../components';
import {
  AccountDeletionMethod,
  AuthMeUser,
  StartAccountDeletionResponse,
} from '../../../services/authServices';
import { startAccountDeletion } from '../../../redux/features/mobileFlow/authSlice';
import { maskPhoneNumber, useOptionalRedux } from './profileHelpers';

export interface DeleteAccountScreenProps {
  onBack?: () => void;
  onTransferOwnership?: () => void;
  onDeleteFamily?: () => void;
  onContinue?: () => void;
  onDeletionStarted?: (challenge: StartAccountDeletionResponse) => void;
  onKeepAccount?: () => void;
  isOwner?: boolean;
  gracePeriodDays?: number;
}

const CrownIcon: React.FC<{ size?: number; color?: string }> = ({
  size = 16,
  color = '#F6C08E',
}) => {
  const s = size / 18;
  const stroke = Math.max(1.4, 1.5 * s);

  const pts: [number, number, number, number, string][] = [
    [2.5 * s, 12 * s, 1.5 * s, 4.5 * s, 'l-outer'],
    [1.5 * s, 4.5 * s, 6 * s, 7.5 * s, 'l-inner'],
    [6 * s, 7.5 * s, 9 * s, 1.5 * s, 'c-left'],
    [9 * s, 1.5 * s, 12 * s, 7.5 * s, 'c-right'],
    [12 * s, 7.5 * s, 16.5 * s, 4.5 * s, 'r-inner'],
    [16.5 * s, 4.5 * s, 15.5 * s, 12 * s, 'r-outer'],
    [2 * s, 12 * s, 16 * s, 12 * s, 'base'],
  ];

  return (
    <View
      style={{
        width: 18 * s,
        height: 14 * s,
        marginRight: 8,
        position: 'relative',
      }}
    >
      {pts.map(([x1, y1, x2, y2, key]) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.sqrt(dx * dx + dy * dy);
        const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
        return (
          <View
            key={key}
            style={{
              position: 'absolute',
              left: (x1 + x2) / 2 - len / 2,
              top: (y1 + y2) / 2 - stroke / 2,
              width: len,
              height: stroke,
              backgroundColor: color,
              borderRadius: stroke / 2,
              transform: [{ rotate: `${deg}deg` }],
            }}
          />
        );
      })}
    </View>
  );
};

export const DeleteAccountScreen: React.FC<DeleteAccountScreenProps> = ({
  onBack,
  onTransferOwnership,
  onDeleteFamily,
  onContinue,
  onDeletionStarted,
  onKeepAccount,
  isOwner: isOwnerProp,
  gracePeriodDays = 30,
}) => {
  const insets = useSafeAreaInsets();
  const { state: reduxState, dispatch, hasStore } = useOptionalRedux();

  const authUser = (reduxState?.auth?.user as AuthMeUser | null) ?? null;
  const starting: boolean = reduxState?.auth?.deletionStarting ?? false;

  const hasPhone = Boolean(authUser?.phoneNumber);
  const hasEmail = Boolean(authUser?.email);
  const hideSensitiveNumbers = authUser?.hideSensitiveNumbers ?? true;

  const [selectedMethod, setSelectedMethod] = useState<AccountDeletionMethod>(
    hasPhone || !hasEmail ? 'PHONE' : 'EMAIL'
  );
  const [ownerBlockerDialog, setOwnerBlockerDialog] = useState<{
    visible: boolean;
    code?: string;
    title: string;
    description: string;
    primaryText: string;
  }>({
    visible: false,
    title: '',
    description: '',
    primaryText: 'OK',
  });

  const isOwner = useMemo(() => {
    if (typeof isOwnerProp === 'boolean') return isOwnerProp;
    if (!hasStore) return true;
    const role = String(authUser?.family?.myRole || '').toUpperCase();
    return role === 'FAMILY_OWNER' || role === 'OWNER';
  }, [isOwnerProp, hasStore, authUser?.family?.myRole]);

  const effectiveMethod: AccountDeletionMethod = useMemo(() => {
    if (selectedMethod === 'EMAIL' && hasEmail) return 'EMAIL';
    if (selectedMethod === 'PHONE' && hasPhone) return 'PHONE';
    if (hasPhone) return 'PHONE';
    if (hasEmail) return 'EMAIL';
    return 'PHONE';
  }, [selectedMethod, hasPhone, hasEmail]);

  const handleContinuePress = async () => {
    if (onContinue && !hasStore) {
      onContinue();
      return;
    }

    if (!dispatch) {
      onContinue?.();
      return;
    }

    if (!hasPhone && !hasEmail) {
      setOwnerBlockerDialog({
        visible: true,
        title: 'No verification contact available',
        description:
          'This account has no mobile number or email on file to verify deletion.',
        primaryText: 'OK',
      });
      return;
    }

    try {
      const challenge = await dispatch(
        startAccountDeletion(effectiveMethod)
      ).unwrap();
      if (onDeletionStarted) {
        onDeletionStarted(challenge);
      } else {
        onContinue?.();
      }
    } catch (err: any) {
      const code = err?.code;
      const message =
        err?.message || 'Unable to start account deletion. Please try again.';
      if (code === 'OWNER_MUST_TRANSFER') {
        setOwnerBlockerDialog({
          visible: true,
          code,
          title: 'Transfer ownership first',
          description: message,
          primaryText: 'Transfer ownership',
        });
      } else if (code === 'OWNER_IS_ONLY_ADULT') {
        setOwnerBlockerDialog({
          visible: true,
          code,
          title: 'Delete family first',
          description: message,
          primaryText: 'Delete family',
        });
      } else {
        setOwnerBlockerDialog({
          visible: true,
          title: 'Cannot delete account',
          description: message,
          primaryText: 'OK',
        });
      }
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" />

      {/* Main Inner Content */}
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

          <Text style={styles.topBarTitle}>Delete account</Text>

          <View style={styles.circlePlaceholder} />
        </View>

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Main Heading */}
          <Text style={styles.heading}>Delete your account?</Text>
          <Text style={styles.subheading}>
            This deletes your HosynQ account. Your family keeps using HosynQ without you.
          </Text>

          {/* Owner Alert Card */}
          {isOwner && (
            <View style={styles.ownerCard}>
              <View style={styles.ownerHeader}>
                <View style={styles.ownerTitleRow}>
                  <CrownIcon size={16} color="#F6C08E" />
                  <Text style={styles.ownerTitle}>You’re the Owner</Text>
                </View>

                <TouchableOpacity
                  onPress={onTransferOwnership}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Transfer ownership"
                >
                  <Text style={styles.transferText}>Transfer</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.ownerSubtitle}>
                Make someone else Owner first, or delete the whole family.
              </Text>
            </View>
          )}

          {/* Section Label: WHAT HAPPENS */}
          <Text style={styles.sectionLabel}>WHAT HAPPENS</Text>

          {/* What Happens Card */}
          <View style={styles.consequencesCard}>
            <View style={styles.consequenceRow}>
              <Feather
                name="x"
                size={18}
                color="#F06A6A"
                style={styles.consequenceIcon}
              />
              <Text style={styles.consequenceText}>
                Your profile and Life Profile are deleted
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.consequenceRow}>
              <Feather
                name="x"
                size={18}
                color="#F06A6A"
                style={styles.consequenceIcon}
              />
              <Text style={styles.consequenceText}>Just Us chats are deleted</Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.consequenceRow}>
              <Feather
                name="check"
                size={18}
                color="#6FD9A6"
                style={styles.consequenceIcon}
              />
              <Text style={styles.consequenceText}>
                Things you added to shared lists stay with the family
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.consequenceRow}>
              <Feather
                name="check"
                size={18}
                color="#6FD9A6"
                style={styles.consequenceIcon}
              />
              <Text style={styles.consequenceText}>
                You have {gracePeriodDays} days to change your mind
              </Text>
            </View>
          </View>

          {/* Channel chooser when both phone and email are available */}
          {hasStore && hasPhone && hasEmail ? (
            <>
              <Text style={styles.sectionLabel}>VERIFY VIA</Text>
              <View style={styles.consequencesCard}>
                <TouchableOpacity
                  style={styles.channelRow}
                  onPress={() => setSelectedMethod('PHONE')}
                  activeOpacity={0.75}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: effectiveMethod === 'PHONE' }}
                  accessibilityLabel="Verify deletion via mobile OTP"
                >
                  <Feather
                    name="smartphone"
                    size={17}
                    color="#8A97AB"
                    style={styles.consequenceIcon}
                  />
                  <Text style={styles.consequenceText}>
                    Mobile OTP (
                    {maskPhoneNumber(authUser?.phoneNumber, hideSensitiveNumbers)})
                  </Text>
                  <View
                    style={[
                      styles.radioOuter,
                      effectiveMethod === 'PHONE' && styles.radioOuterActive,
                    ]}
                  >
                    {effectiveMethod === 'PHONE' ? (
                      <View style={styles.radioInner} />
                    ) : null}
                  </View>
                </TouchableOpacity>

                <View style={styles.divider} />

                <TouchableOpacity
                  style={styles.channelRow}
                  onPress={() => setSelectedMethod('EMAIL')}
                  activeOpacity={0.75}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: effectiveMethod === 'EMAIL' }}
                  accessibilityLabel="Verify deletion via email OTP"
                >
                  <Feather
                    name="mail"
                    size={17}
                    color="#8A97AB"
                    style={styles.consequenceIcon}
                  />
                  <Text style={styles.consequenceText}>
                    Email code ({authUser?.email})
                  </Text>
                  <View
                    style={[
                      styles.radioOuter,
                      effectiveMethod === 'EMAIL' && styles.radioOuterActive,
                    ]}
                  >
                    {effectiveMethod === 'EMAIL' ? (
                      <View style={styles.radioInner} />
                    ) : null}
                  </View>
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </ScrollView>
      </View>

      {/* Fixed Bottom Action Container */}
      <View
        style={[
          styles.bottomContainer,
          { paddingBottom: Math.max(insets.bottom, 16) + 8 },
        ]}
      >
        <TouchableOpacity
          style={[styles.continueButton, starting && { opacity: 0.7 }]}
          onPress={handleContinuePress}
          disabled={starting}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Continue"
        >
          {starting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.continueButtonText}>Continue</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.keepAccountButton}
          onPress={onKeepAccount || onBack}
          disabled={starting}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Keep my account"
        >
          <Text style={styles.keepAccountText}>Keep my account</Text>
        </TouchableOpacity>
      </View>

      <AppDialog
        asModal={false}
        visible={ownerBlockerDialog.visible}
        type="warning"
        title={ownerBlockerDialog.title}
        description={ownerBlockerDialog.description}
        primaryButtonText={ownerBlockerDialog.primaryText}
        onPrimaryPress={() => {
          const code = ownerBlockerDialog.code;
          setOwnerBlockerDialog((prev) => ({ ...prev, visible: false }));
          if (code === 'OWNER_MUST_TRANSFER') {
            onTransferOwnership?.();
          } else if (code === 'OWNER_IS_ONLY_ADULT') {
            onDeleteFamily?.();
          }
        }}
        secondaryButtonText={
          ownerBlockerDialog.code ? 'Cancel' : undefined
        }
        onSecondaryPress={() =>
          setOwnerBlockerDialog((prev) => ({ ...prev, visible: false }))
        }
        onClose={() =>
          setOwnerBlockerDialog((prev) => ({ ...prev, visible: false }))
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
    paddingBottom: 24,
  },
  heading: {
    fontSize: 26,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    letterSpacing: -0.4,
    marginBottom: 8,
  },
  subheading: {
    fontSize: 15,
    color: '#8A97AB',
    lineHeight: 22,
    marginBottom: 20,
  },
  ownerCard: {
    backgroundColor: '#1A2236',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#5A4128',
    padding: 16,
  },
  ownerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ownerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ownerTitle: {
    fontSize: 15,
    fontFamily: 'Roboto-Bold',
    color: '#F6C08E',
  },
  transferText: {
    fontSize: 14,
    fontFamily: 'Roboto-SemiBold',
    color: '#F6C08E',
  },
  ownerSubtitle: {
    fontSize: 13,
    color: '#E6EBF2',
    lineHeight: 18,
    marginTop: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: 'Roboto-Bold',
    color: '#8A97AB',
    letterSpacing: 1.2,
    marginTop: 24,
    marginBottom: 12,
  },
  consequencesCard: {
    backgroundColor: '#122440',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F3352',
    overflow: 'hidden',
  },
  consequenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  consequenceIcon: {
    marginRight: 14,
  },
  consequenceText: {
    fontSize: 15,
    color: '#FFFFFF',
    fontFamily: 'Roboto-Medium',
    flex: 1,
    lineHeight: 20,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#485A75',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  radioOuterActive: {
    borderColor: '#F0913A',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#F0913A',
  },
  divider: {
    height: 1,
    backgroundColor: '#1F3352',
  },
  bottomContainer: {
    paddingHorizontal: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#1F3352',
    backgroundColor: '#0B1A2F',
  },
  continueButton: {
    height: 54,
    borderRadius: 27,
    backgroundColor: '#F06A6A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButtonText: {
    fontSize: 16,
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
  },
  keepAccountButton: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  keepAccountText: {
    fontSize: 16,
    fontFamily: 'Roboto-SemiBold',
    color: '#F0913A',
  },
});
