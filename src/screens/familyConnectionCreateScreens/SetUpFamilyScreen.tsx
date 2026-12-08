import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  ScrollView,
  Modal,
  Pressable,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Feather from '@react-native-vector-icons/feather';
import { RFValue } from 'react-native-responsive-fontsize';
import Colors from '../../units/Colors';
import CommonBtn from '../../components/CommonBtn';
import { FamilyHeader, FamilyOptionCard } from './components';
import { useAppDispatch, useAppSelector } from '../../redux';
import {
  fetchMyInvitesThunk,
  acceptMemberInviteThunk,
  declineMemberInviteThunk,
} from '../../redux/features/family/familySlice';
import { MyInviteData } from '../../services/familyServices';
import { Fonts } from '../../units';

export type FamilySetupType = 'create' | 'join';

export interface SetUpFamilyScreenProps {
  initialType?: FamilySetupType;
  onBack?: () => void;
  onContinue?: (selectedType: FamilySetupType) => void;
  onJoinFamily?: () => void;
  onInviteAccepted?: (data: { memberId?: string; familyName?: string }) => void;
}

const isJestEnv = (): boolean =>
  typeof globalThis !== 'undefined' &&
  Boolean((globalThis as any).process?.env?.JEST_WORKER_ID);

const formatInviteRole = (role?: string): string => {
  switch ((role || '').toUpperCase()) {
    case 'FAMILY_OWNER':
      return 'Owner';
    case 'FAMILY_ADMIN':
      return 'Family admin';
    case 'ADULT_MEMBER':
    case 'FAMILY_ADULT':
    case 'ADULT':
      return 'Adult member';
    case 'DEPENDENT_CHILD_PROFILE':
      return 'Child member';
    default:
      return role || 'Family member';
  }
};

const SetUpFamilyScreen: React.FC<SetUpFamilyScreenProps> = ({
  initialType = 'create',
  onBack,
  onContinue,
  onJoinFamily,
  onInviteAccepted,
}) => {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const [selectedType, setSelectedType] =
    useState<FamilySetupType>(initialType);
  const [dismissedInviteIds, setDismissedInviteIds] = useState<string[]>([]);
  const [modalError, setModalError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState<
    'accept' | 'decline' | null
  >(null);

  const myInvites = useAppSelector(state => state.family?.myInvites || []);

  useEffect(() => {
    if (!isJestEnv()) {
      dispatch(fetchMyInvitesThunk());
    }
  }, [dispatch]);

  const activeInvite: MyInviteData | null = useMemo(() => {
    const visible = myInvites.filter(
      inv => !dismissedInviteIds.includes(inv.id),
    );
    return visible.length > 0 ? visible[0] : null;
  }, [myInvites, dismissedInviteIds]);

  const handleContinue = () => {
    if (selectedType === 'join' && onJoinFamily) {
      onJoinFamily();
    } else {
      onContinue?.(selectedType);
    }
  };

  const handleAcceptInvite = async () => {
    if (!activeInvite || submittingAction) return;
    setModalError(null);
    setSubmittingAction('accept');
    try {
      const res = await dispatch(
        acceptMemberInviteThunk(activeInvite.id),
      ).unwrap();
      const resolvedMemberId = res?.memberId || res?.family?.memberId;
      onInviteAccepted?.({
        memberId: resolvedMemberId,
        familyName: res?.family?.name || activeInvite.familyName,
      });
    } catch (err: any) {
      setModalError(
        typeof err === 'string'
          ? err
          : err?.message || 'Could not accept invitation. Please try again.',
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleDeclineInvite = async () => {
    if (!activeInvite || submittingAction) return;
    setModalError(null);
    setSubmittingAction('decline');
    try {
      await dispatch(declineMemberInviteThunk(activeInvite.id)).unwrap();
    } catch (err: any) {
      setModalError(
        typeof err === 'string'
          ? err
          : err?.message || 'Could not decline invitation. Please try again.',
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleDismissInvite = () => {
    if (!activeInvite || submittingAction) return;
    setModalError(null);
    setDismissedInviteIds(prev => [...prev, activeInvite.id]);
  };

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <StatusBar barStyle="light-content" />

      {/* Header with Step 4 of 4 and 90% progress bar */}
      <FamilyHeader
        onBack={onBack}
        stepText="Step 4 of 4"
        progressPercent={90}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View>
          {/* Title & Subtitle */}
          <View style={styles.headingSection}>
            <Text style={styles.title}>Set up your family</Text>
            <Text style={styles.subtitle}>
              Start a new family space, or join one that someone at home has
              already created.
            </Text>
          </View>

          {/* Option Cards */}
          <View style={styles.optionsSection}>
            {/* Option 1: Create a family */}
            <FamilyOptionCard
              id="create"
              title="Create a family"
              description="You'll be the Owner. Invite everyone once it's set up."
              isSelected={selectedType === 'create'}
              onSelect={id => setSelectedType(id as FamilySetupType)}
              icon={
                <Feather
                  name="home"
                  size={20}
                  color={
                    selectedType === 'create'
                      ? Colors.primary
                      : Colors.textSecondary
                  }
                />
              }
            />

            {/* Option 2: Join a family */}
            <FamilyOptionCard
              id="join"
              title="Join a family"
              description="Use the Family ID or invite someone sent you. The family admin approves you."
              isSelected={selectedType === 'join'}
              onSelect={id => setSelectedType(id as FamilySetupType)}
              icon={
                <Feather
                  name="user-plus"
                  size={20}
                  color={
                    selectedType === 'join'
                      ? Colors.primary
                      : Colors.textSecondary
                  }
                />
              }
            />
          </View>
        </View>

        {/* Bottom Section */}
        <View style={styles.bottomSection}>
          <CommonBtn
            title="Continue"
            onPress={handleContinue}
            backgroundColor={Colors.primary}
            textColor="#FFFFFF"
            height={56}
            borderRadius={28}
            fontSize={RFValue(15)}
          />
        </View>
      </ScrollView>

      {/* Pending Family Invite Modal (APIs 9, 10, 11) */}
      <Modal
        animationType="fade"
        transparent
        visible={Boolean(activeInvite)}
        onRequestClose={handleDismissInvite}
        statusBarTranslucent
      >
        <Pressable style={styles.modalOverlay} onPress={handleDismissInvite}>
          <Pressable
            style={styles.modalCard}
            onPress={e => e.stopPropagation()}
          >
            <View style={styles.modalTopRow}>
              <View style={styles.modalBadgeIcon}>
                <Feather name="mail" size={22} color={Colors.primary} />
              </View>
              <TouchableOpacity
                onPress={handleDismissInvite}
                disabled={Boolean(submittingAction)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close invite modal"
              >
                <Feather name="x" size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalTitle}>You've been invited!</Text>
            <Text style={styles.modalSubtitle}>
              {activeInvite?.invitedBy
                ? `${activeInvite.invitedBy} invited you to join their family on HosynQ.`
                : 'Someone invited you to join their family on HosynQ.'}
            </Text>

            <View style={styles.inviteDetailsBox}>
              <View style={styles.inviteFamilyHeader}>
                <View style={styles.inviteFamilyAvatar}>
                  <Text style={styles.inviteFamilyAvatarText}>
                    {(activeInvite?.familyName || 'F')
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={styles.inviteFamilyTextGroup}>
                  <Text style={styles.inviteFamilyName} numberOfLines={1}>
                    {activeInvite?.familyName || 'Family'}
                  </Text>
                  <Text style={styles.inviteFamilyMeta}>
                    {typeof activeInvite?.memberCount === 'number'
                      ? `${activeInvite.memberCount} member${
                          activeInvite.memberCount === 1 ? '' : 's'
                        }`
                      : 'Family space'}
                  </Text>
                </View>
              </View>

              <View style={styles.inviteDivider} />

              <View style={styles.inviteDetailRow}>
                <Text style={styles.inviteDetailLabel}>Invited by</Text>
                <Text style={styles.inviteDetailValue}>
                  {activeInvite?.invitedBy || 'Family Admin'}
                </Text>
              </View>

              <View style={styles.inviteDetailRow}>
                <Text style={styles.inviteDetailLabel}>Your role</Text>
                <Text style={styles.inviteDetailValue}>
                  {formatInviteRole(activeInvite?.role)}
                </Text>
              </View>
            </View>

            {Boolean(modalError) && (
              <Text style={styles.modalErrorText}>{modalError}</Text>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.acceptButton,
                  Boolean(submittingAction) && styles.actionDisabled,
                ]}
                onPress={handleAcceptInvite}
                disabled={Boolean(submittingAction)}
                accessibilityRole="button"
                accessibilityLabel="Accept invite"
              >
                {submittingAction === 'accept' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.acceptButtonText}>Accept & Join</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.declineButton,
                  Boolean(submittingAction) && styles.actionDisabled,
                ]}
                onPress={handleDeclineInvite}
                disabled={Boolean(submittingAction)}
                accessibilityRole="button"
                accessibilityLabel="Decline invite"
              >
                {submittingAction === 'decline' ? (
                  <ActivityIndicator
                    size="small"
                    color={Colors.textSecondary}
                  />
                ) : (
                  <Text style={styles.declineButtonText}>Decline</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

export default SetUpFamilyScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 24,
    justifyContent: 'space-between',
  },
  headingSection: {
    alignItems: 'center',
    marginBottom: 28,
  },
  title: {
    fontSize: RFValue(22),
    fontFamily: Fonts.bold,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: Platform.OS === 'ios' ? RFValue(12) : RFValue(11),
    fontFamily: Fonts.light,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: RFValue(19),
    paddingHorizontal: 12,
  },
  optionsSection: {
    marginTop: 6,
  },
  bottomSection: {
    marginTop: 32,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(4, 9, 18, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#101E31',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#1C2F46',
    padding: 22,
  },
  modalTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  modalBadgeIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(240, 145, 58, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(240, 145, 58, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: RFValue(18),
    fontFamily: 'Roboto-Bold',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: RFValue(12.5),
    color: Colors.textSecondary,
    lineHeight: RFValue(18),
    marginBottom: 18,
  },
  inviteDetailsBox: {
    backgroundColor: '#0A1728',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    padding: 14,
    marginBottom: 16,
  },
  inviteFamilyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inviteFamilyAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  inviteFamilyAvatarText: {
    color: '#0A111F',
    fontSize: RFValue(16),
    fontFamily: 'Roboto-Bold',
  },
  inviteFamilyTextGroup: {
    flex: 1,
  },
  inviteFamilyName: {
    color: '#FFFFFF',
    fontSize: RFValue(15),
    fontFamily: 'Roboto-Bold',
  },
  inviteFamilyMeta: {
    color: Colors.textSecondary,
    fontSize: RFValue(11.5),
    marginTop: 2,
  },
  inviteDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: 12,
  },
  inviteDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 3,
  },
  inviteDetailLabel: {
    color: '#8E9BAE',
    fontSize: RFValue(12),
  },
  inviteDetailValue: {
    color: '#FFFFFF',
    fontSize: RFValue(12.5),
    fontFamily: 'Roboto-Medium',
  },
  modalErrorText: {
    color: '#F87171',
    fontSize: RFValue(12),
    textAlign: 'center',
    marginBottom: 12,
  },
  modalActions: {
    gap: 10,
  },
  acceptButton: {
    height: 50,
    borderRadius: 25,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptButtonText: {
    color: '#FFFFFF',
    fontSize: RFValue(14),
    fontFamily: 'Roboto-Bold',
  },
  declineButton: {
    height: 46,
    borderRadius: 23,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#273C56',
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineButtonText: {
    color: '#CBD5E1',
    fontSize: RFValue(13.5),
    fontFamily: 'Roboto-SemiBold',
  },
  actionDisabled: {
    opacity: 0.6,
  },
});
